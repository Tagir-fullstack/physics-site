import type { VercelRequest, VercelResponse } from '@vercel/node'
import type { ClerkUser } from './auth.js'
import type { StudentIdentity } from './mechanicsAssessment.js'
import { setProfileCookie } from './studentProfile.js'
import { registerStudent } from './studentRegistration.js'

// A public variant number never authenticates a student. Reuse only a verified
// account/private cookie. Anonymous name collisions require recovery; a verified
// account may create its own namesake without taking over the earlier profile.
export async function studentForWork(req: VercelRequest, res: VercelResponse, account: ClerkUser | null, identity: StudentIdentity): Promise<StudentIdentity | null> {
  const result=await registerStudent(req,account,identity)
  if(!result)return null
  const profile=result.profile
  if(result.code)setProfileCookie(req,res,result.code)
  return { lastName: profile.lastName, firstName: profile.firstName, group: profile.group, studentProfileId: profile.id, variantNumber: profile.variantNumber }
}

export const STUDENT_RECOVERY_REQUIRED = 'Профиль с такими данными уже существует. Войдите в связанный аккаунт или восстановите профиль по личному коду либо ссылке преподавателя.'
