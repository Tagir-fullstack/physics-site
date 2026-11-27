import { labCommentInputError } from '../../src/lib/labCommentInput.js'
import {assignedLabVariant} from './labVariantOverrides.js'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { metric } from '@vercel/functions'
import { labCommentStore } from './labCommentStore.js'
import { forbiddenLabComment, moderationMessage } from './labCommentPolicy.js'
import { databaseSql } from './db.js'
import { getClerkUser, hasPremiumAccess, hasLiteAccess, isAdmin, type ClerkUser } from './auth.js'
import { educationOwner } from './educationOwner.js'
import { currentStudent, sameOrigin, publicProfile } from './studentProfile.js'
import { electroStore } from './electrostaticsStore.js'
import { capacitanceStore, type CapScope } from './capacitanceStore.js'
import { CAP_MODES, capGrade, capNumber, capVariant, capVoltages, parseCapNotebook } from '../../src/lib/capacitance.js'
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
export async function capacitanceScope(account: ClerkUser): Promise<CapScope | null> {
  if (isAdmin(account)) return { teacherId: null, reviewerId: account.userId }
  if (!hasPremiumAccess(account)) return null
  const owner = await educationOwner(account)
  const [teacher] = await databaseSql`select user_id from education_profiles where user_id=${owner.userId} and role='teacher' and teacher_status='approved' and merged_into_user_id is null`
  return teacher ? { teacherId: owner.userId, reviewerId: account.userId } : null
}
const defaults = { account: getClerkUser, profile: currentStudent, scope: capacitanceScope, student: electroStore.expectedStudent, store: capacitanceStore, comments:labCommentStore,assigned:assignedLabVariant }
const studentSubmission = (r: Record<string, unknown>) => { const v = r.variant as { number: number; reference: number }; return { ...r, variant: { number: v.number, reference: v.reference } } }
export function createCapacitanceHandler(deps: Omit<typeof defaults,'comments'|'assigned'> & {comments?:typeof labCommentStore;assigned?:typeof assignedLabVariant} = defaults) {
  return async (req: VercelRequest, res: VercelResponse) => {
    res.setHeader('Cache-Control', 'private, no-store'); res.setHeader('Vary', 'Authorization, Cookie')
    try {
      if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
      const account = await deps.account(req)
      if (!account) return res.status(401).json({ error: 'Войдите в аккаунт.' })
      const comments=deps.comments??labCommentStore
      if(req.method==='GET'&&req.query.view==='comments'){
        if(!hasLiteAccess(account))return res.status(403).json({error:'Комментарии доступны с Lite или PRO.'})
        const before=typeof req.query.before==='string'?req.query.before:null
        if(before&&(!Number.isFinite(Date.parse(before))||before.length>40))return res.status(400).json({error:'Неверная страница.'})
        return res.status(200).json(await comments.list(account.userId,isAdmin(account),before))
      }
      if (req.method === 'GET' && (req.query.view === 'list' || req.query.view === 'detail')) {
        const access = await deps.scope(account)
        if (!access) return res.status(403).json({ error: 'Мониторинг доступен администратору и подтверждённому преподавателю с PRO.' })
        if (req.query.view === 'list') {
          const page = Number(req.query.page ?? 0)
          if (!Number.isSafeInteger(page) || page < 0 || page > 10000) return res.status(400).json({ error: 'Некорректная страница.' })
          return res.status(200).json({ ...await deps.store.list(access, page), canManage: isAdmin(account) })
        }
        if (typeof req.query.id !== 'string' || !uuid.test(req.query.id)) return res.status(400).json({ error: 'Выберите студента.' })
        const student = await deps.student(access, req.query.id)
        if (!student) return res.status(404).json({ error: 'Студент недоступен.' })
        return res.status(200).json({ student, variant: deps.assigned ? await deps.assigned('capacitance',student.id,capVariant(student.variantNumber)) : capVariant(student.variantNumber), history: await deps.store.mine(student.id) })
      }
      if (req.method === 'POST') {
        if (!sameOrigin(req) || !req.headers.authorization?.startsWith('Bearer ')) return res.status(403).json({ error: 'Нужна подтверждённая сессия этого сайта.' })
        let body: Record<string, unknown>
        try {
          let raw = req.body
          if (raw === undefined) { const chunks: Buffer[] = []; let size = 0; for await (const chunk of req) { const b = Buffer.from(chunk); size += b.length; if (size > 64000) throw Error(); chunks.push(b) } raw = Buffer.concat(chunks).toString('utf8') }
          if (Buffer.byteLength(typeof raw === 'string' ? raw : JSON.stringify(raw)) > 64000) throw Error()
          body = typeof raw === 'string' ? JSON.parse(raw) : raw
          if (!body || typeof body !== 'object' || Array.isArray(body)) throw Error()
        } catch { return res.status(400).json({ error: 'Неверный формат или слишком большой отчёт.' }) }
        if(['comment','deleteComment','blockComments'].includes(String(body.action))){
          if(!hasLiteAccess(account))return res.status(403).json({error:'Комментарии доступны с Lite или PRO.'})
          if(body.action!=='comment'){
            if(!isAdmin(account))return res.status(403).json({error:'Модерация доступна только администратору.'})
            if(body.action==='deleteComment'){
              if(typeof body.id!=='string'||!uuid.test(body.id))return res.status(400).json({error:'Выберите комментарий.'})
              await comments.remove(body.id)
            }else{
              if(typeof body.userId!=='string'||!/^user_[A-Za-z0-9]+$/.test(body.userId)||typeof body.blocked!=='boolean')return res.status(400).json({error:'Выберите пользователя и действие.'})
              await comments.block(body.userId,body.blocked)
            }
            metric('lab_comment_outcome',1,{outcome:'moderated'})
            return res.status(200).json({ok:true})
          }
          if(typeof body.id!=='string'||!uuid.test(body.id)||typeof body.content!=='string'||body.content.trim().length<2||body.content.length>1500||Array.from(body.content as string).some(c=>c.charCodeAt(0)<32&&!['\n','\r','\t'].includes(c)))return res.status(400).json({error:'Комментарий должен содержать от 2 до 1500 символов.'})
          const profile=await deps.profile(req,account)
          if(!profile)return res.status(401).json({error:'Откройте свой профиль студента.'})
          const content=body.content.trim()
          const formatError=labCommentInputError(content)
          if(formatError){metric('lab_comment_outcome',1,{outcome:'invalid_format'});return res.status(400).json({error:formatError})}
          const rejected=forbiddenLabComment(content,(process.env.LAB_COMMENT_BANNED_WORDS||'').split(',').map(s=>s.trim()).filter(Boolean))
          const commentStarted=Date.now()
          const result=await comments.post(account.userId,`${profile.lastName} ${profile.firstName}`.trim().slice(0,255),body.id,content,rejected)
          metric('lab_comment_duration_ms',Date.now()-commentStarted)
          if(result.conflict)return res.status(409).json({error:'Изменённый комментарий нужно отправить заново.'})
          if(result.limited)return res.status(429).json({error:'Подождите 10 секунд перед новым комментарием.'})
          metric('lab_comment_outcome',1,{outcome:result.blocked?'blocked':result.rejected?'rejected':'published'})
          if(result.blocked||result.rejected)return res.status(result.blocked?403:422).json({error:moderationMessage(Number(result.warnings),Boolean(result.blocked)),warnings:Number(result.warnings),blocked:Boolean(result.blocked)})
          return res.status(200).json({ok:true,warnings:Number(result.warnings),blocked:false})
        }
        if (body.action === 'review') {
          const access = await deps.scope(account)
          if (!access) return res.status(403).json({ error: 'Нет доступа к проверке.' })
          if (typeof body.id !== 'string' || !uuid.test(body.id) || !Number.isSafeInteger(body.reviewVersion) || Number(body.reviewVersion) < 0 || !['accepted','revision'].includes(String(body.status)) || typeof body.comment !== 'string' || body.comment.length > 5000 || body.status === 'revision' && body.comment.trim().length < 3) return res.status(400).json({ error: 'Проверьте статус и комментарий.' })
          const result = await deps.store.review(access, body.id, Number(body.reviewVersion), String(body.status), body.comment.trim())
          return result ? res.status(200).json({ ok: true }) : res.status(409).json({ error: 'Работа уже изменена или недоступна. Обновите данные.' })
        }
        if (body.action !== 'submit') return res.status(400).json({ error: 'Неизвестное действие.' })
        if(!hasLiteAccess(account))return res.status(403).json({error:'Таблица и сдача работы №7 доступны с Lite или PRO.'})
        const profile = await deps.profile(req, account)
        if (!profile) return res.status(401).json({ error: 'Откройте свой профиль студента.' })
        const notebook = parseCapNotebook(body.notebook)
        if (typeof body.id !== 'string' || !uuid.test(body.id) || !notebook || notebook.conclusion.trim().length < 10 || CAP_MODES.some(m => notebook.rows[m].some(r => ![r.u,r.integral,r.result].every(s => Number.isFinite(capNumber(s))) || capNumber(r.u) < .1 || capNumber(r.u) > 2 || capNumber(r.integral) <= 0 || capNumber(r.integral) >= 10 || capNumber(r.result) <= 0))) return res.status(400).json({ error: 'Заполните 25 измерений и расчётов без перегрузки при U = 0,1…2 В и добавьте вывод (от 10 символов).' })
        const variant = deps.assigned ? await deps.assigned('capacitance',profile.id,capVariant(profile.variantNumber)) : capVariant(profile.variantNumber)
        const submission = await deps.store.save(body.id, profile.id, variant, notebook, capGrade(notebook, variant))
        return submission ? res.status(200).json({ submission: studentSubmission(submission) }) : res.status(409).json({ error: 'Эта отправка уже использована. Повторите с новой копией отчёта.' })
      }
      if (req.query.view) return res.status(400).json({ error: 'Неизвестный вид данных.' })
      const profile = await deps.profile(req, account)
      if (!profile) return res.status(401).json({ error: 'Откройте профиль студента.' })
      const access = await deps.scope(account)
      const v = deps.assigned ? await deps.assigned('capacitance',profile.id,capVariant(profile.variantNumber)) : capVariant(profile.variantNumber)
      // Hidden component ratings and integrator constant are exposed only in authorized monitoring.
      return res.status(200).json({ profile: publicProfile(profile), variant: { version: v.version, number: v.number, reference: v.reference, voltages:v.voltages??capVoltages(v.number) }, canUsePro: hasPremiumAccess(account), canMonitor: !!access, canUseLite:hasLiteAccess(account), canModerateComments:isAdmin(account), liteUntil:account.liteUntil??null, history: hasLiteAccess(account)?(await deps.store.mine(profile.id)).map(studentSubmission):[] })
    } catch (e) {
      return res.status(503).json({ error: (e as { code?: string }).code === '42P01' ? 'Хранилище лабораторной ещё не настроено. Черновик сохранён в браузере.' : 'Сервис лабораторной временно недоступен. Повторите позже.' })
    }
  }
}
export const capacitanceLab = createCapacitanceHandler()
