import type {VercelRequest,VercelResponse} from '@vercel/node'
import {metric} from '@vercel/functions'
import {LABS} from '../../src/data/labs.js'
import {validateLabParameters,type EditableLab} from '../../src/lib/labVariantEditing.js'
import {isAdmin,type ClerkUser} from './auth.js'
import {currentStudent,sameOrigin,bodyOf} from './studentProfile.js'
import {databaseSql as sql} from './db.js'
import {labOverride,labVariantBaseline,replaceLabVariant} from './labVariantOverrides.js'
import {referenceDrawing} from './electrostaticsReference.js'
import type {ElectroVariant} from '../../src/lib/electrostatics.js'
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export async function labVariantAdministration(req:VercelRequest,res:VercelResponse,account:ClerkUser|null){
  res.setHeader('Cache-Control','private, no-store');res.setHeader('Vary','Authorization, Cookie')
  const lab=req.query.kind as EditableLab
  if(!LABS.some(l=>l.id===lab))return res.status(400).json({error:'Выберите лабораторную.'})
  if(req.method==='GET'&&req.query.view==='own'){
    const profile=await currentStudent(req,account)
    const override=profile?await labOverride(lab,profile.id):null
    return res.status(200).json({assignment:override,studentId:profile?.id??null})
  }
  if(!isAdmin(account))return res.status(403).json({error:'Менять назначенные варианты может только администратор.'})
  if(req.method==='GET'&&req.query.view==='students'){
    const q=typeof req.query.q==='string'?req.query.q.trim().slice(0,120):''
    const rows=await sql`select id,last_name as "lastName",first_name as "firstName",student_group as "group",variant_number as "variantNumber" from student_profiles where merged_into is null and (${!q} or strpos(lower(last_name||' '||first_name||' '||student_group||' '||variant_number::text),lower(${q}))>0) order by lower(last_name),lower(first_name),id limit 50`
    return res.status(200).json({students:rows})
  }
  const body=req.method==='POST'?await bodyOf(req):{}
  if(req.method==='POST'&&(!sameOrigin(req)||!req.headers.authorization?.startsWith('Bearer ')))return res.status(403).json({error:'Нужна подтверждённая сессия этого сайта.'})
  const id=req.method==='POST'?body.studentId:req.query.id
  if(typeof id!=='string'||!uuid.test(id))return res.status(400).json({error:'Выберите студента.'})
  const [raw]=await sql`select id,last_name,first_name,student_group,variant_number from student_profiles where id=${id}::uuid and merged_into is null`
  if(!raw)return res.status(404).json({error:'Студент не найден. Обновите список.'})
  const student={id:String(raw.id),lastName:String(raw.last_name),firstName:String(raw.first_name),group:String(raw.student_group),variantNumber:Number(raw.variant_number)}
  const current=await labOverride(lab,id),parameters=current?.parameters??await labVariantBaseline(lab,student),revision=current?.revision??0
  if(req.method==='GET'){
    const history=await sql`select revision,previous_parameters as "previousParameters",parameters,reason,created_at as "createdAt" from lab_variant_changes where student_id=${id}::uuid and lab=${lab} order by revision desc limit 20`
    return res.status(200).json({student,parameters,revision,history})
  }
  if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'})
  if(!['preview','replace'].includes(String(body.action)))return res.status(400).json({error:'Неизвестное действие.'})
  let candidate
  try{candidate=validateLabParameters(lab,body.parameters,student.variantNumber)}catch(e){return res.status(400).json({error:(e as Error).message})}
  if(body.action==='preview')return res.status(200).json({parameters:candidate,...(lab==='electrostatics'?{drawing:referenceDrawing(candidate as ElectroVariant)}:{})})
  if(!Number.isSafeInteger(body.revision)||body.revision!==revision||typeof body.reason!=='string'||body.reason.trim().length<3||body.reason.length>500||body.confirmName!==`${student.lastName} ${student.firstName}`)return res.status(409).json({error:'Обновите вариант, укажите причину и подтвердите ФИО студента.'})
  const started=performance.now(),saved=await replaceLabVariant(lab,id,student.variantNumber,revision,parameters,candidate,body.reason.trim(),account!.userId)
  metric('lab_variant_replace',1,{lab,outcome:saved?'saved':'conflict'});metric('lab_variant_replace_ms',performance.now()-started,{lab})
  return saved?res.status(200).json({student,...saved}):res.status(409).json({error:'Вариант уже изменён. Обновите страницу.'})
}
