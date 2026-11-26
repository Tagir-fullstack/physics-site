import type { VercelRequest, VercelResponse } from '@vercel/node'
import { eq } from 'drizzle-orm'
import { db, schema } from './_lib/db.js'
import { bodyOf, accountOwnsProfile, canonicalStudent, currentStudent, hash, identityFrom, profileForToken, publicProfile, sameOrigin, setProfileCookie, tokenOf, PROFILE_COOKIE, linkStudentAccount } from './_lib/studentProfile.js'
import { getClerkUser, isAdmin } from './_lib/auth.js'
import { findStudentRecovery, redeemStudentRecovery, issueStudentRecovery } from './_lib/studentRecovery.js'
import { deleteStudent } from './_lib/deleteStudent.js'
import { electrostaticsLab } from './_lib/electrostaticsLab.js'
import { studentMerge } from './_lib/studentMerge.js'
import { registerStudent } from './_lib/studentRegistration.js'
import { clementLab } from './_lib/clementLab.js'
import { capacitanceLab } from './_lib/capacitanceLab.js'
import { labVariantAdministration } from './_lib/labVariantAdministration.js'
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  try {
    if(req.query.lab==='variant-administration')return await labVariantAdministration(req,res,await getClerkUser(req))
    if (req.query.lab === 'electrostatics') return await electrostaticsLab(req, res)
    if (req.query.lab === 'clement-desormes') return await clementLab(req, res)
    if (req.query.lab === 'capacitance') return await capacitanceLab(req, res)
    const account = await getClerkUser(req)
    if(req.headers.authorization?.startsWith('Bearer ')&&!account)return res.status(401).json({code:'AUTH_REFRESH_REQUIRED',error:'Сессия Google не подтверждена. Повторите вход.'})
    if(req.method==='POST'&&!sameOrigin(req))return res.status(403).json({error:'Запрос с другого сайта запрещён.'})
    const body=req.method==='POST'?await bodyOf(req):{}
    // Administrative operations authenticate the operator's account; they do not
    // depend on that operator having a healthy personal student profile.
    if(body.action==='deleteStudent')return await deleteStudent(req,res,account,body)
    if(body.action==='previewStudentMerge'||body.action==='mergeStudentProfiles')return await studentMerge(req,res,account,body)
    if(req.method==='GET'&&req.query.view==='mergeCandidates')return await studentMerge(req,res,account)
    const profile = await currentStudent(req, account)
    if (req.method === 'GET') { if (profile && (await profileForToken(tokenOf(req)))?.id === profile.id) setProfileCookie(req, res, tokenOf(req)); return res.status(200).json({ profile: profile ? publicProfile(profile) : null }) }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
    if (!sameOrigin(req)) return res.status(403).json({ error: 'Запрос с другого сайта запрещён.' })
    if (body.action === 'issueRecovery') {
      if (!isAdmin(account)) return res.status(403).json({ error: 'Выдавать ссылки восстановления может только администратор.' })
      if (typeof body.studentId !== 'string' || !/^[a-f0-9-]{36}$/i.test(body.studentId)) return res.status(400).json({ error: 'Выберите профиль студента.' })
      const [student] = await db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.id, body.studentId)).limit(1)
      if (!student) return res.status(404).json({ error: 'Профиль не найден.' })
      const recovery = await issueStudentRecovery(student.id, account!.userId)
      return res.status(200).json({ path: `/student/recover?from=clement-desormes#token=${encodeURIComponent(recovery.token)}`, expiresAt: recovery.expiresAt })
    }
    if (body.action === 'previewRecovery' || body.action === 'redeemRecovery') {
      const recovery = await findStudentRecovery(body.token)
      if (!recovery) return res.status(410).json({ error: 'Ссылка недействительна, уже использована или срок её действия истёк. Попросите преподавателя выдать новую.' })
      const recoveredStudent=await canonicalStudent(recovery.student)
      if (account && (recoveredStudent.clerkId && !await accountOwnsProfile(account.userId,recoveredStudent.id) || profile && await accountOwnsProfile(account.userId,profile.id) && profile.id !== recoveredStudent.id)) return res.status(409).json({ error: 'Сейчас открыт другой аккаунт. Выйдите из него и снова откройте ссылку преподавателя.' })
      if (body.action === 'previewRecovery') {
        const [variant] = await db.select({ code: schema.oberbeckVariants.code }).from(schema.oberbeckVariants).where(eq(schema.oberbeckVariants.studentId, recoveredStudent.id)).limit(1)
        return res.status(200).json({ profile: publicProfile(recoveredStudent), variantCode: variant?.code ?? null, expiresAt: recovery.link.expiresAt.toISOString() })
      }
      const redeemed = await redeemStudentRecovery(body.token, account?.userId)
      if (!redeemed) return res.status(410).json({ error: 'Ссылка уже использована или недействительна. Попросите преподавателя выдать новую.' })
      setProfileCookie(req, res, redeemed.sessionToken)
      return res.status(200).json({ profile: publicProfile(recoveredStudent) })
    }
    if (body.action === 'linkAccount') {
      if (!profile || !account || !req.headers.authorization?.startsWith('Bearer ')) return res.status(401).json({ error: 'Сначала войдите в аккаунт и откройте свой профиль студента.' })
      if (body.profileId && body.profileId !== profile.id) return res.status(409).json({ error: 'Открыт другой профиль. Вернитесь к своему профилю перед привязкой аккаунта.' })
      const linked = await linkStudentAccount(profile.id, account.userId)
      if (!linked) return res.status(409).json({ error: 'Профиль уже связан с другим аккаунтом.' })
      return res.status(200).json({ profile: publicProfile(linked) })
    }
    if (body.action === 'logout') {
      res.setHeader('Set-Cookie', `${PROFILE_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${process.env.VERCEL_ENV === 'production' || req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}`)
      return res.status(200).json({ ok: true })
    }
    if (body.action === 'recover') {
      if (typeof body.code === 'string' && /^OB-/i.test(body.code.trim())) return res.status(400).json({ error: 'Это номер варианта, а не личный код. Войдите через ранее связанный аккаунт Google или попросите преподавателя прислать ссылку восстановления.' })
      const recovered = await profileForToken(body.code)
      if (!recovered) return res.status(401).json({ error: 'Код восстановления не подходит.' })
      if (account && (recovered.clerkId && !await accountOwnsProfile(account.userId,recovered.id) || profile && await accountOwnsProfile(account.userId,profile.id) && profile.id !== recovered.id)) return res.status(409).json({ error: 'Этот профиль относится к другому аккаунту. Выйдите из текущего аккаунта перед восстановлением.' })
      setProfileCookie(req, res, body.code as string)
      return res.status(200).json({ profile: publicProfile(recovered) })
    }
    if (body.action === 'recoveryCode') { if (!profile || (await profileForToken(tokenOf(req)))?.id !== profile.id) return res.status(401).json({ error: 'Для профиля с аккаунтом используйте вход через Google на другом устройстве.' }); return res.status(200).json({ code: tokenOf(req) }) }
    const identity = identityFrom(body.student)
    if (!identity) return res.status(400).json({ error: 'Проверьте фамилию, имя и группу.' })
    if (body.action === 'update') {
      if (!profile) return res.status(401).json({ error: 'Сначала войдите в свой профиль.' })
      if(account&&!profile.clerkId&&!await linkStudentAccount(profile.id,account.userId))return res.status(409).json({error:'Профиль уже связан с другим аккаунтом.'})
      const ownedIdentity=account&&await accountOwnsProfile(account.userId,profile.id)?{...identity,identityKey:hash(`account:${profile.clerkId??account.userId}:${identity.identityKey}`)}:identity
      const [updated] = await db.update(schema.studentProfiles).set({ ...ownedIdentity, updatedAt: new Date() }).where(eq(schema.studentProfiles.id, profile.id)).returning()
      return res.status(200).json({ profile: publicProfile(updated) })
    }
    if (body.action !== 'create') return res.status(400).json({ error: 'Неизвестное действие.' })
    const registered=await registerStudent(req,account,identity)
    if(!registered)return res.status(409).json({code:'STUDENT_RECOVERY_REQUIRED',error:'Профиль уже сохранён. Войдите в связанный Google-аккаунт или восстановите доступ по личному коду.'})
    if(registered.code)setProfileCookie(req,res,registered.code)
    return res.status(registered.created?201:200).json({profile:publicProfile(registered.profile),...(registered.code?{code:registered.code}:{})})
  } catch (error) {
    const duplicate = (e: unknown): boolean => !!e && typeof e === 'object' && ('code' in e && e.code === '23505' || 'cause' in e && duplicate(e.cause))
    return res.status(duplicate(error) ? 409 : 503).json({ error: duplicate(error) ? 'Такое ФИО и группа уже используются другим профилем.' : 'Не удалось сохранить профиль. Повторите позже.' })
  }
}
