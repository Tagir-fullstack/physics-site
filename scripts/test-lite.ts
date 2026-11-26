import assert from 'node:assert/strict'
import {activeLiteUntil,validLiteGrant} from '../src/lib/lite'
import {hasLiteAccess,hasPremiumAccess,premiumFromMetadata,type ClerkUser} from '../api/_lib/auth'
import {forbiddenLabComment,moderationMessage} from '../api/_lib/labCommentPolicy'
import {createLiteAdministration} from '../api/_lib/liteAdministration'
import type {VercelRequest,VercelResponse} from '@vercel/node'
const future=new Date(Date.now()+86400000).toISOString()
assert.equal(activeLiteUntil(null),null);assert.equal(activeLiteUntil('bad'),null);assert.equal(activeLiteUntil('2000-01-01'),null)
assert.equal(validLiteGrant('не дата'),null)
assert.equal(validLiteGrant(future),future)
const lite:ClerkUser={userId:'user_student',email:'',isPremium:false,liteUntil:future}
assert.equal(hasLiteAccess(lite),true);assert.equal(hasPremiumAccess(lite),false);assert.equal(premiumFromMetadata({plan:'lite',premiumUntil:future}),false)
assert.equal(hasLiteAccess({...lite,liteUntil:'2000-01-01'}),false);assert.equal(hasLiteAccess({...lite,liteUntil:null,isPremium:true}),true)
for(const word of ['блядь','сука','пиздец','ХУЙ','fucking','shit','қотақ','сІгу','х у й','х.у.й','х\u200bуй','xуй','пизд3ц','заебали'])assert.equal(forbiddenLabComment(word),true,word)
for(const text of ['Спасибо за объяснение','Подстрахуй измерение','Бледный цвет шкалы','Формула ёмкости','class assignment','Общий результат','хорошая лабораторная'])assert.equal(forbiddenLabComment(text),false,text)
assert.equal(forbiddenLabComment('Нельзя СПАМ', ['спам']),true)
assert.ok(moderationMessage(1,false).includes('2 предупреждения'));assert.ok(moderationMessage(2,false).includes('1 предупреждение'));assert.ok(moderationMessage(3,true).includes('заблокировано'))
let account:ClerkUser|null=lite,updates=0
const handler=createLiteAdministration({account:async()=>account,update:async(_target,until,inspect)=>{if(!inspect)updates++;return {userId:'user_student',name:'Студент',liteUntil:until}}})
async function call(body:unknown,headers:Record<string,string>={}){
 let status=200,payload:Record<string,unknown>={};const req={method:'POST',headers:{host:'localhost:5173',origin:'http://localhost:5173',authorization:'Bearer fixture',...headers},body} as VercelRequest
 const res={setHeader(){},status(n:number){status=n;return res},json(p:Record<string,unknown>){payload=p;return res}} as unknown as VercelResponse
 await handler(req,res);return {status,payload}
}
const body={action:'grant',target:'student@example.com',until:future,isPremium:true}
assert.equal((await call(body)).status,403);assert.equal(updates,0)
account={...lite,accessRole:'admin'}
assert.equal((await call(body,{origin:'https://evil.test'})).status,403)
assert.equal((await call(body,{authorization:''})).status,403)
assert.equal((await call({...body,until:null})).status,400)
assert.equal((await call({...body,until:'2000-01-01'})).status,400)
assert.equal((await call({...body,target:'bad'})).status,400)
assert.equal((await call(body)).status,200);assert.equal(updates,1)
assert.equal((await call({...body,action:'inspect'})).status,200);assert.equal(updates,1)
assert.equal((await call({...body,action:'revoke'})).status,200);assert.equal(updates,2)
console.log('PASS: Lite expiry, no PRO escalation, admin-only term grants/revokes, CSRF, moderation dictionary and warning messages')
