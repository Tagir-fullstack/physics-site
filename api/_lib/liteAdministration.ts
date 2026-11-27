import type { VercelRequest,VercelResponse } from '@vercel/node'
import { createClerkClient } from '@clerk/backend'
import { getClerkUser,isAdmin,type ClerkUser } from './auth.js'
import { sameRequestOrigin } from './requestSecurity.js'
import { activeLiteUntil,validLiteGrant } from '../../src/lib/lite.js'
import { metric } from '@vercel/functions'
const defaults={
  account:getClerkUser,
  async update(target:string,until:string|null,inspect:boolean,actor:string){
    const secret=process.env.CLERK_SECRET_KEY||''
    if(!secret||process.env.VERCEL_ENV==='production'&&!secret.startsWith('sk_live_'))throw Error('Clerk unavailable')
    const clerk=createClerkClient({secretKey:secret})
    const user=/^user_[A-Za-z0-9]+$/.test(target)?await clerk.users.getUser(target):await clerk.users.getUserList({emailAddress:[target],limit:2}).then(r=>r.data.length===1?r.data[0]:null)
    if(!user || !target.startsWith('user_')&&!user.emailAddresses.some(e=>e.emailAddress.toLowerCase()===target.toLowerCase()&&e.verification?.status==='verified')) return null
    if(!inspect)await clerk.users.updateUserMetadata(user.id,{privateMetadata:{capacitanceLiteUntil:until,capacitanceLiteGrantedBy:actor,capacitanceLiteUpdatedAt:new Date().toISOString()}})
    return {userId:user.id,name:user.fullName||user.emailAddresses.find(e=>e.id===user.primaryEmailAddressId)?.emailAddress||user.id,liteUntil:inspect?activeLiteUntil(user.privateMetadata.capacitanceLiteUntil):until}
  },
}
export const updateLiteAccount = defaults.update

export function createLiteAdministration(deps:{account:(r:VercelRequest)=>Promise<ClerkUser|null>;update:typeof defaults.update}=defaults){
 return async(req:VercelRequest,res:VercelResponse)=>{
  res.setHeader('Cache-Control','private, no-store')
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'})
  const actor=await deps.account(req)
  if(!actor)return res.status(401).json({error:'Войдите в аккаунт.'})
  if(!isAdmin(actor))return res.status(403).json({error:'Только администратор может назначать Lite.'})
  if(!req.headers.authorization?.startsWith('Bearer ')||!sameRequestOrigin(req))return res.status(403).json({error:'Нужна подтверждённая сессия этого сайта.'})
  try{
   let raw=req.body
   if(raw===undefined){const chunks:Buffer[]=[];let size=0;for await(const chunk of req){const b=Buffer.from(chunk);size+=b.length;if(size>4096)return res.status(413).json({error:'Запрос слишком большой.'});chunks.push(b)}raw=Buffer.concat(chunks).toString('utf8')}
   if(Buffer.byteLength(typeof raw==='string'?raw:JSON.stringify(raw??null))>4096)return res.status(413).json({error:'Запрос слишком большой.'})
   const body=typeof raw==='string'?JSON.parse(raw):raw
   if(!body||!['inspect','grant','revoke'].includes(body.action)||typeof body.target!=='string')return res.status(400).json({error:'Укажите аккаунт и действие.'})
   const target=body.target.trim()
   if(!/^user_[A-Za-z0-9]+$/.test(target)&&!(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)&&target.length<=254))return res.status(400).json({error:'Укажите email или полный ID аккаунта.'})
   const until=body.action==='grant'?validLiteGrant(body.until):null
   if(body.action==='grant'&&!until)return res.status(400).json({error:'Укажите будущую дату окончания.'})
   const started=Date.now()
   const result=await deps.update(target,until,body.action==='inspect',actor.userId)
   if(!result)return res.status(404).json({error:'Аккаунт не найден. Студент должен зарегистрироваться на сайте.'})
   metric('lite_admin_duration_ms',Date.now()-started)
   metric('lite_admin_action',1,{action:body.action})
   return res.status(200).json(result)
  }catch{return res.status(503).json({error:'Не удалось изменить Lite. Повторите позже.'})}
 }
}
export const handleLiteAdministration=createLiteAdministration()
