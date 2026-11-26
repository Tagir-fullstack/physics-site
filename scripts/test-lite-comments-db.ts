import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {databaseSql as sql} from '../api/_lib/db'
import {labCommentStore as store} from '../api/_lib/labCommentStore'
const users=Array.from({length:4},()=>`user_liteTest${randomUUID().replaceAll('-','')}`)
try{
 const id=randomUUID()
 const retry=await Promise.all(Array.from({length:4},()=>store.post(users[0],'Тест повтора',id,'плохое сообщение',true)))
 assert.ok(retry.every(r=>r.warnings===1&&!r.blocked),'A retry never adds a warning')
 const warnings=await Promise.all(Array.from({length:3},()=>store.post(users[1],'Тест параллельных',randomUUID(),'плохое сообщение',true)))
 assert.deepEqual(warnings.map(r=>r.warnings).sort(),[1,2,3]);assert.equal(warnings.filter(r=>r.blocked).length,1)
 const blocked=await store.post(users[1],'Тест',randomUUID(),'Хорошее сообщение',false)
 assert.equal(blocked.blocked,true)
 const [count]=await sql`select count(*)::int as n from capacitance_comments where user_id=${users[1]}`
 assert.equal(count.n,0,'A blocked author cannot publish')
 await store.block(users[1],false)
 const unblocked=await store.post(users[1],'Тест',randomUUID(),'После снятия блокировки',false)
 assert.equal(unblocked.blocked,false);assert.equal(unblocked.warnings,0)
 const goodId=randomUUID(),content="Текст <img src=x onerror=alert(1)> ' ; select 1 --"
 const published=await store.post(users[2],'Тест автора',goodId,content,false)
 assert.equal(published.rejected,false)
 await store.post(users[2],'Тест автора',goodId,content,false)
 assert.equal((await store.post(users[2],'Тест автора',goodId,'Подмена содержимого',false)).conflict,true)
 assert.equal((await store.post(users[2],'Тест автора',randomUUID(),'Второе сообщение без паузы',false)).limited,true)
 const discussion=await store.list(users[2],false,null)
 const own=discussion.comments.find(c=>c.id===goodId)
 assert.equal(own?.content,content);assert.equal(own?.authorId,null,'Peer account IDs are not exposed')
 assert.deepEqual(discussion.moderation,[])
 assert.equal('student_id' in own!,false);assert.equal('notebook' in own!,false)
 const admin=await store.list(users[3],true,null)
 assert.equal(admin.comments.find(c=>c.id===goodId)?.authorId,users[2])
 await store.remove(goodId)
 assert.equal((await store.list(users[2],false,null)).comments.some(c=>c.id===goodId),false)
 console.log('PASS: real DB concurrent warnings/retries, third-strike ban, unblock/reset, rate limit, idempotency, privacy and deletion')
}finally{
 for(const user of users)await sql`delete from capacitance_comment_moderation where user_id=${user}`
}
