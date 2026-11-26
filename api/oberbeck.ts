import {labOverride} from './_lib/labVariantOverrides.js'
import { randomBytes, randomInt } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { desc, eq, or, sql as drizzleSql } from 'drizzle-orm'
import { db, schema } from './_lib/db.js'
import { getClerkUser, isAdmin } from './_lib/auth.js'
import { bodyOf, canonicalStudent, currentStudent, publicProfile, sameOrigin } from './_lib/studentProfile.js'
import { createOberbeckVariant, expectedOberbeckTables, variantFingerprint, type OberbeckVariant } from '../src/lib/oberbeckVariant.js'
import { issueStudentRecovery } from './_lib/studentRecovery.js'
async function variantForProfile(studentId:string){
  const [row]=await db.select({variant:schema.oberbeckVariants}).from(schema.oberbeckVariants).innerJoin(schema.studentProfiles,eq(schema.oberbeckVariants.studentId,schema.studentProfiles.id))
    .where(or(eq(schema.studentProfiles.id,studentId),eq(schema.studentProfiles.mergedInto,studentId)))
    .orderBy(drizzleSql`case when ${schema.oberbeckVariants.studentId}=${studentId}::uuid then 0 else 1 end`,desc(schema.oberbeckVariants.createdAt)).limit(1)
  if(!row)return undefined
  const override=await labOverride('oberbeck',studentId)
  return override?{...row.variant,parameters:override.parameters,code:`${row.variant.code}-R${override.revision}`}:row.variant
}
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  try {
    const body = req.method === 'POST' ? await bodyOf(req) : null
    if (body?.action === 'issueRecovery') {
      const user = await getClerkUser(req)
      if (!isAdmin(user) || !req.headers.authorization?.startsWith('Bearer ')) return res.status(403).json({ error: 'Восстанавливать доступ может только администратор с подтверждённой сессией.' })
      if (!sameOrigin(req)) return res.status(403).json({ error: 'Запрос с другого сайта запрещён.' })
      if (typeof body.variantId !== 'string' || !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(body.variantId)) return res.status(400).json({ error: 'Выберите вариант студента.' })
      const [variant] = await db.select().from(schema.oberbeckVariants).where(eq(schema.oberbeckVariants.id, body.variantId)).limit(1)
      if (!variant) return res.status(404).json({ error: 'Вариант не найден.' })
      const recovery = await issueStudentRecovery(variant.studentId, user!.userId)
      return res.status(201).json({ ...recovery, variantId: variant.id, variantCode: variant.code })
    }
    if (req.method === 'GET' && req.query.view === 'lookup') {
      if (!isAdmin(await getClerkUser(req))) return res.status(403).json({ error: 'Загружать варианты студентов может только администратор.' })
      const number = Number(req.query.number)
      if (!Number.isSafeInteger(number) || number < 1) return res.status(400).json({ error: 'Введите целый положительный номер варианта.' })
      const [source]=await db.select().from(schema.studentProfiles).where(eq(schema.studentProfiles.variantNumber,number)).limit(1)
      const variant=source?await variantForProfile((await canonicalStudent(source)).id):null
      if(!variant)return res.status(404).json({error:'У этого номера ещё нет варианта Обербека.'})
      return res.status(200).json({parameters:variant.parameters})
    }
    if (req.method === 'GET' && ['list', 'expected'].includes(String(req.query.view))) {
      if (!isAdmin(await getClerkUser(req))) return res.status(403).json({ error: 'Доступ к вариантам разрешён только администратору.' })
      const query = db.select({ variant: schema.oberbeckVariants, student: schema.studentProfiles }).from(schema.oberbeckVariants).innerJoin(schema.studentProfiles, eq(schema.oberbeckVariants.studentId, schema.studentProfiles.id))
      if (req.query.view === 'expected') {
        const id = typeof req.query.id === 'string' && /^[a-f0-9-]{36}$/.test(req.query.id) ? req.query.id : ''
        if (!id) return res.status(400).json({ error: 'Не указан вариант.' })
        const [row] = await query.where(eq(schema.oberbeckVariants.id, id)).limit(1)
        if (!row) return res.status(404).json({ error: 'Вариант не найден.' })
        const student=await canonicalStudent(row.student),override=await labOverride('oberbeck',student.id),parameters=(override?.parameters??row.variant.parameters) as OberbeckVariant
        return res.status(200).json({ id: row.variant.id, code: override?`${row.variant.code}-R${override.revision}`:row.variant.code, student: publicProfile(student), parameters, expected: expectedOberbeckTables(parameters) })
      }
      const rows=await query.orderBy(desc(schema.oberbeckVariants.createdAt))
      const variants=new Map<string,{id:string;code:string;student:ReturnType<typeof publicProfile>;parameters:unknown;createdAt:Date;primary:boolean}>()
      for(const row of rows){
        const student=await canonicalStudent(row.student),primary=row.variant.studentId===student.id,override=await labOverride('oberbeck',student.id)
        if(!variants.has(student.id)||primary)variants.set(student.id,{id:row.variant.id,code:override?`${row.variant.code}-R${override.revision}`:row.variant.code,student:publicProfile(student),parameters:override?.parameters??row.variant.parameters,createdAt:row.variant.createdAt,primary})
      }
      return res.status(200).json({variants:[...variants.values()].map(({primary,...row})=>{void primary;return row})})
    }
    const profile = await currentStudent(req)
    if (!profile) return res.status(401).json({ error: 'Укажите ФИО и группу перед началом лабораторной.' })
    const find = () => variantForProfile(profile.id)
    let variant = await find()
    if (req.method === 'POST') {
      if (!sameOrigin(req)) return res.status(403).json({ error: 'Запрос с другого сайта запрещён.' })
      if (body?.action !== 'start') return res.status(400).json({ error: 'Неизвестное действие.' })
      for (let i = 0; !variant && i < 12; i++) {
        const parameters = createOberbeckVariant(() => randomInt(0, 1_000_000) / 1_000_000)
        await db.insert(schema.oberbeckVariants).values({ studentId: profile.id, code: `OB-${randomBytes(5).toString('hex').toUpperCase()}`, parameters, fingerprint: variantFingerprint(parameters) }).onConflictDoNothing()
        variant = await find()
      }
      if (!variant) throw new Error('Variant allocation failed')
    } else if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' })
    return res.status(200).json({ variant: variant ? { id: variant.id, code: variant.code, parameters: variant.parameters } : null, profile: publicProfile(profile) })
  } catch { return res.status(503).json({ error: 'Не удалось загрузить варианты. Повторите позже.' }) }
}
