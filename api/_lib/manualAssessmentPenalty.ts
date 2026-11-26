import { and, eq, sql } from 'drizzle-orm'
import { db, schema } from './db.js'

// Call only after verifying administrator access and the assessment's period.
export async function appendManualPenalty(attemptId: string, input: { id: string; points: number; reason: string; actor: string }) {
  if (!Number.isInteger(input.points) || input.points < 1 || input.points > 100 || input.reason.trim().length < 5 || !input.actor) throw new Error('Invalid manual penalty')
  const event = JSON.stringify([{ ...input, type: 'manual-penalty', at: new Date().toISOString() }])
  const marker = JSON.stringify([{ id: input.id }])
  // Atomic, idempotent append also retains simultaneous student events.
  return db.update(schema.assessmentAttempts).set({ violations: sql`coalesce(${schema.assessmentAttempts.violations}, '[]'::jsonb) || ${event}::jsonb` }).where(and(
    eq(schema.assessmentAttempts.id, attemptId),
    sql`not (coalesce(${schema.assessmentAttempts.violations}, '[]'::jsonb) @> ${marker}::jsonb)`,
    sql`${schema.assessmentAttempts.variantData}->'penaltyPolicy'->'waiver' is null`,
    sql`${schema.assessmentAttempts.variantData}->'penaltyPolicy'->>'version' in ('1', '2')`,
  )).returning({ id: schema.assessmentAttempts.id })
}

// Match both position and complete event so a stale screen cannot delete a
// different row after another teacher has changed the journal.
export async function deleteAssessmentEvent(attemptId: string, index: number, event: unknown) {
  if (!Number.isInteger(index) || index < 0) throw new Error('Invalid event index')
  const expected = JSON.stringify(event)
  return db.update(schema.assessmentAttempts).set({ violations: sql`${schema.assessmentAttempts.violations} - ${index}::integer` }).where(and(
    eq(schema.assessmentAttempts.id, attemptId),
    sql`${schema.assessmentAttempts.violations}->${index}::integer = ${expected}::jsonb`,
  )).returning({ id: schema.assessmentAttempts.id })
}
