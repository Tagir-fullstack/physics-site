import { assessmentAbsence, violationCount } from '../src/lib/assessmentAbsence'
import { appendManualPenalty, deleteAssessmentEvent } from '../api/_lib/manualAssessmentPenalty.js'
import { assessmentPenalty } from '../src/lib/assessmentPolicy.js'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createAssessmentHandler } from '../api/mechanics-assessment.js'
import midterm from '../api/midterm-assessment.js'
import oberbeck from '../api/oberbeck.js'
import studentProfile from '../api/student-profile.js'
import { handleSessionRequest, finalizeExpiredSessionAttempts } from '../api/_lib/assessmentSessions.js'
import { databaseSql as sql } from '../api/_lib/db.js'
import { createVariant, variantFingerprint, createVariantCode, gradeVariant, reviewVariant, type MechanicsVariant, type StudentIdentity } from '../api/_lib/mechanicsAssessment.js'

// A separate test ID and period: never alter any real student's work or schedule.
const key = `session-test-${randomBytes(6).toString('hex')}`
const testId = key as 'mechanics'
const publicHandler = createAssessmentHandler(testId)
const admin = { userId: 'fixture-admin', email: '', isPremium: false, accessRole: 'admin' as const }
const engine = { create: createVariant, fingerprint: variantFingerprint, code: createVariantCode, grade: gradeVariant, scale: 1, student: (v: unknown) => v as StudentIdentity, respond: async () => ({}) }
type Browser = { cookies: Record<string, string> }
async function call(browser: Browser, body?: Record<string, unknown>, query = {}, teacher = false, handler = publicHandler, origin = 'http://localhost:5173') {
  let status = 200; let payload: Record<string, unknown> = {}
  const req = { method: body ? 'POST' : 'GET', body, query, cookies: { ...browser.cookies }, headers: { host: 'localhost:5173', origin, ...(teacher ? { authorization: 'Bearer fixture-only-helper' } : {}) } } as unknown as VercelRequest
  const headers = new Map<string, string | string[]>()
  const res = { getHeader: (name: string) => headers.get(name.toLowerCase()), setHeader: (name: string, value: string | string[]) => { headers.set(name.toLowerCase(), value); if (name.toLowerCase() === 'set-cookie') for (const cookie of Array.isArray(value) ? value : [value]) { const [key, token] = cookie.split(';')[0].split('='); browser.cookies[key] = token } }, status: (s: number) => { status = s; return res }, json: (p: Record<string, unknown>) => { payload = p; return res } } as unknown as VercelResponse
  // Only helper tests inject an already-verified user. Public tests always use real auth middleware.
  if (teacher) assert.equal(await handleSessionRequest(req, res, body ?? {}, testId, admin, engine), true)
  else await handler(req, res)
  return { status, payload }
}
const teacher: Browser = { cookies: {} }, one: Browser = { cookies: {} }, two: Browser = { cookies: {} }, late: Browser = { cookies: {} }, rejected: Browser = { cookies: {} }
const fixtureSurname = 'Проверочный ' + Array.from(randomBytes(12), n => String.fromCharCode(0x430 + n % 32)).join('')
const student = (name: string, group = 'B076') => ({ lastName: fixtureSurname, firstName: name, group })
const adminCall = (body: Record<string, unknown>) => call(teacher, { ...body, period: key }, {}, true)
try {
  await sql`insert into assessment_periods(key,test_id,name,active,max_points_tenths) values(${key},${key},'Fixture only',true,20)`
  assert.equal((await call(one, undefined, { view: 'entry' }, false, midterm)).payload.mode, 'session')
  assert.equal((await call(one, { action: 'start', student: student('Первый'), practice: true, isAdmin: true }, {}, false, midterm)).status, 403)
  assert.equal((await call(one, { action: 'createSession', period: key })).status, 403)
  const created = await adminCall({ action: 'createSession', name: 'Mixed OP fixture', opensAt: new Date(Date.now() - 60_000).toISOString(), startsAt: new Date(Date.now() + 600_000).toISOString(), durationMinutes: 50 })
  assert.equal(created.status, 201)
  const sessionId = created.payload.id, code = created.payload.code
  assert.equal((await call({ cookies: {} }, { action: 'joinSession', code, student: student('Неверный', 'B999') })).status, 400)
  assert.equal((await call({ cookies: {} }, { action: 'joinSession', code, student: student('Пятьдесят', 'B057') })).payload.phase, 'waiting')
  assert.match(String(code), /^\d{6}$/)
  // Existing long codes keep working until the teacher explicitly replaces them.
  const compatibility = await adminCall({ action: 'createSession', name: 'Legacy code fixture', opensAt: new Date(Date.now() - 60_000).toISOString(), startsAt: new Date(Date.now() + 600_000).toISOString(), durationMinutes: 50 })
  assert.equal(compatibility.status, 201)
  const legacyCode = randomBytes(6).toString('hex').toUpperCase()
  await sql`update assessment_sessions set code=${legacyCode} where id=${compatibility.payload.id as string}::uuid and period_key=${key}`
  const oldBrowser: Browser = { cookies: {} }
  const legacyJoined = await call(oldBrowser, { action: 'joinSession', code: legacyCode, student: student('Старый') })
  assert.equal(legacyJoined.payload.phase, 'waiting')
  const simplified = await adminCall({ action: 'shortenSessionCode', sessionId: compatibility.payload.id })
  assert.equal(simplified.status, 200); assert.match(String(simplified.payload.code), /^\d{6}$/)
  assert.equal((await call(oldBrowser, undefined, { view: 'entry' })).payload.participantId, legacyJoined.payload.participantId)
  assert.equal((await call({ cookies: {} }, { action: 'joinSession', code: legacyCode, student: student('Новый') })).status, 404)
  assert.equal((await call({ cookies: {} }, { action: 'joinSession', code: simplified.payload.code, student: student('Новый') })).payload.phase, 'waiting')
  await adminCall({ action: 'endSession', sessionId: compatibility.payload.id })
  assert.equal((await adminCall({ action: 'updateEntryTime', sessionId, opensAt: 'not-a-date' })).status, 400)
  assert.equal((await adminCall({ action: 'updateEntryTime', sessionId, opensAt: new Date(Date.now() + 7200_000).toISOString() })).status, 409)
  const newEntry = new Date(Date.now() - 120_000).toISOString()
  assert.equal((await adminCall({ action: 'updateEntryTime', sessionId, opensAt: newEntry })).status, 200)
  const [updatedSession] = await sql`select opens_at,starts_at,ends_at from assessment_sessions where id=${sessionId as string}::uuid and period_key=${key}`
  assert.equal(new Date(updatedSession.opens_at).toISOString(), newEntry)
  assert.equal(new Date(updatedSession.ends_at).getTime() - new Date(updatedSession.starts_at).getTime(), 50 * 60_000)
  assert.equal((await call(one, { action: 'joinSession', code, student: student('Первый') }, {}, false, publicHandler, 'https://foreign.invalid')).status, 403)
  const joined = await call(one, { action: 'joinSession', code, student: { ...student('Первый'), variantNumber: 999999, studentProfileId: '00000000-0000-4000-8000-000000000000' } })
  assert.equal(joined.payload.phase, 'waiting'); assert.ok(!('tasks' in joined.payload))
  const profile = (await call(one, undefined, {}, false, studentProfile)).payload.profile as { id: string; variantNumber: number }
  assert.ok(profile.variantNumber > 0, 'A new entrant receives one permanent variant number')
  assert.notEqual(profile.variantNumber, 999999, 'A client cannot select or spoof the permanent number')
  assert.ok(one.cookies.physez_student && one.cookies[`physez_exam_${testId}`], 'Both profile and exam cookies survive in one response')
  assert.equal((joined.payload.student as StudentIdentity).variantNumber, profile.variantNumber)
  const lab = await call(one, { action: 'start' }, {}, false, oberbeck)
  assert.equal((lab.payload.profile as { variantNumber: number }).variantNumber, profile.variantNumber, 'Lab and assessment share one profile number')
  assert.equal((await call(one, { action: 'start', student: student('Другой') })).payload.status, 'locked')
  assert.equal((await call(two, { action: 'joinSession', code, student: student('Второй', 'B062') })).payload.phase, 'waiting')
  const removed: Browser = { cookies: {} }
  const waitingRemoved = await call(removed, { action: 'joinSession', code, student: student('Удаляемый') })
  assert.equal((await call(removed, { action: 'revokeParticipant', sessionId, participantId: joined.payload.participantId })).status, 403)
  assert.equal((await adminCall({ action: 'revokeParticipant', sessionId, participantId: waitingRemoved.payload.participantId })).status, 200)
  assert.equal((await call(removed, undefined, { view: 'entry' })).payload.phase, 'rejected')
  assert.equal((await call(removed, { action: 'joinSession', code, student: student('Удаляемый') })).payload.phase, 'rejected')
  assert.equal((await call(removed, { action: 'start' })).payload.status, 'locked')
  assert.equal((await call(removed, { action: 'restoreParticipant', period: key, sessionId, participantId: waitingRemoved.payload.participantId })).status, 403)
  assert.equal((await adminCall({ action: 'restoreParticipant', sessionId, participantId: waitingRemoved.payload.participantId })).status, 200)
  assert.equal((await call(removed, undefined, { view: 'entry' })).payload.phase, 'waiting')
  assert.equal((await call(removed, { action: 'resume' })).payload.status, 'locked', 'Restoration before start must not reveal questions')
  assert.equal((await adminCall({ action: 'restoreParticipant', sessionId, participantId: waitingRemoved.payload.participantId })).status, 409)
  await adminCall({ action: 'revokeParticipant', sessionId, participantId: waitingRemoved.payload.participantId })
  assert.equal((await call({ cookies: {} }, { action: 'joinSession', code, student: student('Первый') })).status, 409)
  assert.equal((await adminCall({ action: 'startSession', sessionId })).status, 200)
  assert.equal((await adminCall({ action: 'shortenSessionCode', sessionId })).status, 409)
  assert.equal((await adminCall({ action: 'updateEntryTime', sessionId, opensAt: newEntry })).status, 409)
  const started = await call(one, { action: 'resume' }), other = await call(two, { action: 'resume' })
  assert.equal(started.payload.status, 'active'); assert.equal((started.payload.tasks as unknown[]).length, 3)
  assert.equal((started.payload.student as StudentIdentity).variantNumber, profile.variantNumber)
  assert.equal(started.payload.expiresAt, other.payload.expiresAt)
  assert.notEqual(started.payload.variantCode, other.payload.variantCode)
  assert.ok(!('review' in started.payload)); assert.ok(!JSON.stringify(started.payload).includes('expected'))
  const roster = await call(teacher, undefined, { view: 'sessions', period: key }, true)
  assert.equal(roster.status, 200)
  const rosterSession = (roster.payload.sessions as Array<{ id: string; participants: Array<{ id: string; attemptId: string | null }> }>).find(s => s.id === sessionId)!
  assert.equal(rosterSession.participants.find(p => p.id === joined.payload.participantId)?.attemptId, started.payload.attemptId)
  assert.equal((await call(one, { action: 'resume', student: student('Подмена') })).payload.attemptId, started.payload.attemptId)
  const pending = await call(late, { action: 'joinSession', code, student: student('Опоздавший') })
  assert.equal(pending.payload.phase, 'pending')
  assert.equal((await call(late, { action: 'start' })).payload.status, 'locked')
  const denied = await call(rejected, { action: 'joinSession', code, student: student('Отклонённый') })
  assert.equal((await adminCall({ action: 'decideParticipant', sessionId, participantId: denied.payload.participantId, admit: false })).status, 200)
  assert.equal((await call(rejected, undefined, { view: 'entry' })).payload.phase, 'rejected')
  assert.equal((await adminCall({ action: 'restoreParticipant', sessionId, participantId: denied.payload.participantId })).status, 200)
  const admittedLate = await call(rejected, { action: 'resume' })
  assert.equal(admittedLate.payload.status, 'active')
  assert.equal(admittedLate.payload.expiresAt, started.payload.expiresAt, 'Previously denied late entrant gets only the common remaining time')
  assert.equal((await adminCall({ action: 'decideParticipant', sessionId, participantId: pending.payload.participantId, admit: true })).status, 200)
  assert.equal((await call(late, { action: 'resume' })).payload.expiresAt, started.payload.expiresAt)
  assert.equal((await adminCall({ action: 'extendParticipant', sessionId, participantId: pending.payload.participantId, minutes: 5, reason: '' })).status, 400)
  assert.equal((await adminCall({ action: 'extendParticipant', sessionId, participantId: pending.payload.participantId, minutes: 5, reason: 'Технический сбой' })).status, 200)
  assert.equal(Date.parse(String((await call(late, { action: 'resume' })).payload.expiresAt)) - Date.parse(String(started.payload.expiresAt)), 300_000)
  const lateAttempt = await call(late, { action: 'resume' })
  await call(late, { action: 'progress', answers: { fixture: { value: 18 } } })
  assert.equal((await adminCall({ action: 'revokeParticipant', sessionId, participantId: pending.payload.participantId })).status, 200)
  for (const action of ['resume', 'start', 'progress', 'submit', 'event']) {
    const revoked = await call(late, { action, answers: { fixture: { value: 999 } }, eventType: 'copy' })
    assert.equal(revoked.payload.status, 'locked'); assert.ok(!('tasks' in revoked.payload))
  }
  assert.equal((await call(late, undefined, { view: 'entry' })).payload.phase, 'rejected')
  const [kept] = await sql`select answers from assessment_attempts where id=${lateAttempt.payload.attemptId as string}::uuid and assessment_key like ${key + '-s-%'}`
  assert.deepEqual(kept.answers, { fixture: { value: 18 } })
  assert.equal((await adminCall({ action: 'restoreParticipant', sessionId, participantId: pending.payload.participantId })).status, 200)
  const restored = await call(late, { action: 'resume' })
  assert.equal(restored.payload.status, 'active')
  assert.equal(restored.payload.attemptId, lateAttempt.payload.attemptId)
  assert.equal(restored.payload.variantCode, lateAttempt.payload.variantCode)
  assert.equal(restored.payload.startedAt, lateAttempt.payload.startedAt)
  assert.equal(restored.payload.expiresAt, lateAttempt.payload.expiresAt)
  assert.deepEqual(restored.payload.answers, kept.answers)
  const [restoredMember] = await sql`select extra_seconds from assessment_participants where id=${pending.payload.participantId as string}::uuid`
  assert.equal(restoredMember.extra_seconds, 300, 'Restore preserves existing individual extension')
  assert.equal((await adminCall({ action: 'saveReveal', revealAt: new Date().toISOString() })).status, 409)
  const future = new Date(Date.now() + 7 * 86400_000).toISOString()
  assert.equal((await adminCall({ action: 'saveReveal', revealAt: future })).status, 200)
  // Real persistence on this isolated attempt: simultaneous retries charge once.
  const penaltyInput = { id: '00000000-0000-4000-8000-000000000025', points: 25, reason: 'Fixture manual penalty', actor: admin.userId }
  await Promise.all(Array.from({ length: 4 }, () => appendManualPenalty(String(started.payload.attemptId), penaltyInput)))
  const [penalized] = await sql`select variant_data, violations from assessment_attempts where id=${started.payload.attemptId as string}::uuid`
  assert.equal(penalized.violations.filter((e: { id: string }) => e.id === penaltyInput.id).length, 1)
  assert.equal(penalized.variant_data.penaltyPolicy.version, 2)
  assert.equal(assessmentPenalty(penalized.variant_data.penaltyPolicy, penalized.violations, 3).penaltyPoints, 25)
  assert.equal((await call(one, { action: 'resume' })).payload.penaltyPoints, 25)
  assert.equal((await call(one, { action: 'event', eventType: 'selection' })).payload.penaltyPoints, 30)
  assert.equal((await call(one, { action: 'event', eventType: 'manual-penalty', points: 1 })).status, 400)
  // Delete exactly one row while a simultaneous append remains intact.
  const deletionId = String(started.payload.attemptId)
  await appendManualPenalty(deletionId, { ...penaltyInput, id: '00000000-0000-4000-8000-000000000007', points: 7 })
  const [beforeDelete] = await sql`select violations from assessment_attempts where id=${deletionId}::uuid`
  const deleteIndex = beforeDelete.violations.length - 1
  const expectedEvent = beforeDelete.violations[deleteIndex]
  const [deleted] = await Promise.all([
    deleteAssessmentEvent(deletionId, deleteIndex, expectedEvent),
    appendManualPenalty(deletionId, { ...penaltyInput, id: '00000000-0000-4000-8000-000000000003', points: 3 }),
  ])
  assert.equal(deleted.length, 1)
  assert.equal((await deleteAssessmentEvent(deletionId, deleteIndex, expectedEvent)).length, 0, 'Stale retry must not delete the shifted row')
  const [afterDelete] = await sql`select violations from assessment_attempts where id=${deletionId}::uuid`
  assert.equal(afterDelete.violations.at(-1).points, 3)
  assert.equal((await call(one, { action: 'resume' })).payload.penaltyPoints, 33)
  assert.equal((await deleteAssessmentEvent(deletionId, deleteIndex, afterDelete.violations.at(-1))).length, 1)
  assert.equal((await call(one, { action: 'resume' })).payload.penaltyPoints, 30)
  const visibilityId = '00000000-0000-4000-8000-000000000018'
  const beforeVisibility = (await call(one, { action: 'resume' })).payload.violationsCount as number
  assert.equal((await call(one, { action: 'event', eventType: 'tab-hidden', visibilityId, at: '2000-01-01T00:00:00Z' })).status, 200)
  assert.equal((await call(one, { action: 'event', eventType: 'tab-visible', visibilityId })).status, 200)
  const [visibilityRow] = await sql`select violations from assessment_attempts where id=${deletionId}::uuid`
  const timed = visibilityRow.violations.filter((e: { visibilityId?: string }) => e.visibilityId === visibilityId)
  assert.equal(timed.length, 2)
  assert.ok(Date.parse(timed[0].at) > Date.parse('2026-01-01'))
  assert.ok(assessmentAbsence(timed, Date.now()).totalMs >= 0)
  assert.equal(assessmentAbsence(timed, Date.now()).ongoing, false)
  assert.equal(violationCount(visibilityRow.violations), beforeVisibility + 1)
  // Remove fixture-only visibility records to keep subsequent grading assertions unchanged.
  for (let i = visibilityRow.violations.length - 1; i >= 0; i--) if (visibilityRow.violations[i].visibilityId === visibilityId) await deleteAssessmentEvent(deletionId, i, visibilityRow.violations[i])
  const [fixtureAttempt] = await sql`select variant_data from assessment_attempts where id=${started.payload.attemptId as string}::uuid and assessment_key like ${key + '-s-%'}`
  const correctAnswers: Record<string, Record<string, string | number>> = {}
  for (const field of reviewVariant(fixtureAttempt.variant_data as MechanicsVariant, {}).fields) {
    (correctAnswers[field.taskId] ??= {})[field.fieldId] = field.expected
  }
  const submitted = await call(one, { action: 'submit', answers: correctAnswers })
  assert.equal(submitted.payload.status, 'sealed')
  assert.equal(submitted.payload.score, 3, 'A submitted grade is visible immediately, before the answer-release date')
  assert.equal(submitted.payload.maxScore, 3)
  assert.equal(submitted.payload.finalPercent, 70)
  assert.equal(submitted.payload.revealAt, future)
  assert.equal((await adminCall({ action: 'restoreParticipant', sessionId, participantId: joined.payload.participantId })).status, 409)
  for (const field of ['tasks', 'review', 'correctness', 'answers', 'variantCode', 'sources', 'taskScores', 'taskMaxScores', 'taskLabels']) assert.ok(!(field in submitted.payload), `Sealed response must not contain ${field}`)
  assert.deepEqual((await call(one, { action: 'resume' })).payload, submitted.payload, 'Reload keeps the grade visible without exposing answers')
  assert.equal((await adminCall({ action: 'extendParticipant', sessionId, participantId: joined.payload.participantId, minutes: 5, reason: 'Сданную нельзя' })).status, 409)
  assert.equal((await call(two, { action: 'restart' })).status, 403)
  await call(two, { action: 'progress', answers: { fixture: { value: 17 } } })
  assert.equal((await adminCall({ action: 'endSession', sessionId })).status, 200)
  assert.equal((await adminCall({ action: 'restoreParticipant', sessionId, participantId: waitingRemoved.payload.participantId })).status, 409)
  await finalizeExpiredSessionAttempts(key, engine)
  const [saved] = await sql`select submitted_at,answers from assessment_attempts where id=${other.payload.attemptId as string}::uuid and assessment_key like ${key + '-s-%'}`
  assert.ok(saved.submitted_at); assert.deepEqual(saved.answers, { fixture: { value: 17 } })
  const finalized = await call(two, { action: 'submit', answers: { fixture: { value: 999 } } })
  assert.equal(finalized.payload.status, 'sealed')
  assert.equal(finalized.payload.score, 0, 'Automatically finalized work also exposes only its aggregate grade')
  assert.ok(!('review' in finalized.payload)); assert.ok(!('correctness' in finalized.payload))
  assert.equal((await call({ cookies: {} }, { action: 'joinSession', code, student: student('После') })).status, 409)
  assert.equal((await adminCall({ action: 'saveReveal', revealAt: new Date(Date.now() + 60_000).toISOString() })).status, 200)
  const scheduled = await call(one, { action: 'resume' })
  assert.equal(scheduled.payload.status, 'sealed')
  assert.ok(!('review' in scheduled.payload)); assert.ok(!('correctness' in scheduled.payload))
  assert.equal((await adminCall({ action: 'saveReveal', revealAt: new Date().toISOString() })).status, 200)
  const released = await call(one, { action: 'resume' })
  assert.equal(released.payload.status, 'submitted'); assert.ok(Array.isArray(released.payload.review)); assert.ok(Array.isArray(released.payload.correctness)); assert.ok('score' in released.payload)
  assert.equal(released.payload.score, submitted.payload.score)
  assert.equal(released.payload.finalPercent, submitted.payload.finalPercent)
  assert.equal((await adminCall({ action: 'saveReveal', revealAt: null })).status, 200)
  const resealed = await call(one, { action: 'resume' })
  assert.equal(resealed.payload.status, 'sealed')
  assert.equal(resealed.payload.score, 3, 'An unset release date hides answers, not the grade')
  assert.ok(!('review' in resealed.payload)); assert.ok(!('correctness' in resealed.payload))
  const oldCookies = { ...removed.cookies }
  assert.equal((await call(removed, { action: 'joinSession', code, student: student('Удаляемый') })).payload.phase, 'rejected', 'Re-entering the rejected session must not restore admission')
  const replacement = await adminCall({ action: 'createSession', name: 'Replacement fixture', opensAt: new Date(Date.now() - 60_000).toISOString(), startsAt: new Date(Date.now() + 600_000).toISOString(), durationMinutes: 50 })
  assert.equal(replacement.status, 201)
  const switched = await call(removed, { action: 'joinSession', code: replacement.payload.code, student: waitingRemoved.payload.student })
  assert.equal(switched.payload.phase, 'waiting')
  assert.notEqual(switched.payload.participantId, waitingRemoved.payload.participantId)
  assert.deepEqual(switched.payload.student, waitingRemoved.payload.student, 'Changing sessions preserves the verified profile and variant number')
  assert.equal((await call(removed, undefined, { view: 'entry' })).payload.participantId, switched.payload.participantId)
  assert.equal((await call({ cookies: oldCookies }, undefined, { view: 'entry' })).payload.phase, 'rejected', 'Original rejection remains in force after switching')
  assert.equal((await call(removed, { action: 'resume' })).payload.status, 'locked', 'The new session still obeys its scheduled start')
  console.log('PASS: waiting room, mixed OPs, scheduled gate, late admission/rejection, same attempt, extension, server deadline, saved-answer finalization, sealed results, common release, origin/auth guards')
} finally {
  // Exact isolated fixture namespace, no real exam or student data.
  await sql`delete from assessment_attempts where assessment_key like ${key + '-s-%'}`
  await sql`delete from assessment_sessions where period_key=${key} and test_id=${key}`
  await sql`delete from assessment_access_settings where period_key=${key}`
  await sql`delete from assessment_periods where key=${key} and test_id=${key}`
  await sql`delete from oberbeck_variants where student_id in (select id from student_profiles where last_name=${fixtureSurname} and clerk_id is null)`
  await sql`delete from student_profiles where last_name=${fixtureSurname} and clerk_id is null`
  console.log('Removed only isolated session-test fixtures.')
}
