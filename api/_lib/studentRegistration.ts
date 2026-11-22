import { randomBytes } from 'node:crypto'
import type { VercelRequest } from '@vercel/node'
import { db, schema } from './db.js'
import type { ClerkUser } from './auth.js'
import { currentStudent, hash, identityFrom, linkStudentAccount, sameOrigin } from './studentProfile.js'

type Profile=NonNullable<Awaited<ReturnType<typeof currentStudent>>>
type Values=typeof schema.studentProfiles.$inferInsert
const defaults={
  current:currentStudent,
  link:linkStudentAccount,
  insert:async(values:Values)=>(await db.insert(schema.studentProfiles).values(values).onConflictDoNothing().returning())[0]??null,
}
/** Google proves account ownership, not ownership of another profile with the same name. */
export function createStudentRegistration(deps=defaults){
  return async(req:VercelRequest,account:ClerkUser|null,identity:unknown):Promise<{profile:Profile;code?:string;created:boolean}|null>=>{
    if(!sameOrigin(req))return null
    const existing=await deps.current(req,account)
    if(existing){
      if(account&&!existing.clerkId){
        const linked=await deps.link(existing.id,account.userId)
        // A concurrent binding must never silently return somebody else's profile.
        if(!linked)return null
        return{profile:linked,created:false}
      }
      return{profile:existing,created:false}
    }
    const parsed=identityFrom(identity)
    if(!parsed)return null
    const secret=randomBytes(24).toString('base64url')
    const values={...parsed,clerkId:account?.userId??null,recoveryHash:hash(secret)}
    let created=await deps.insert(values)
    if(!created){
      // Two tabs can register the same verified account at once.
      const raced=await deps.current(req,account)
      if(raced)return{profile:raced,created:false}
      if(!account)return null
      // Preserve the old person's data. This new, authenticated account can enter
      // a test under its real name; an administrator may later confirm a merge.
      created=await deps.insert({...values,identityKey:hash(`account:${account.userId}:${parsed.identityKey}`)})
      if(!created){const retry=await deps.current(req,account);return retry?{profile:retry,created:false}:null}
    }
    return{profile:created,created:true,code:`${created.id}.${secret}`}
  }
}
export const registerStudent=createStudentRegistration()
