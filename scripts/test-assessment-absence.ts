import assert from 'node:assert/strict'
import { assessmentAbsence, violationCount } from '../src/lib/assessmentAbsence'
import { assessmentPenalty, type AssessmentEvent } from '../src/lib/assessmentPolicy'
import { visibilityMetadata } from '../api/_lib/assessmentVisibility'
const start = Date.parse('2026-11-24T10:00:00Z')
const e = (type: string, seconds: number, visibilityId?: string): AssessmentEvent => ({ type, at: new Date(start + seconds * 1000).toISOString(), ...(visibilityId ? { visibilityId } : {}) })
const events = [e('tab-hidden', 0, 'a'), e('tab-visible', 18, 'a'), e('tab-hidden', 30, 'b'), e('tab-visible', 40, 'b')]
assert.equal(assessmentAbsence(events, start + 50000).totalMs, 28000)
assert.equal(assessmentAbsence([...events, e('tab-hidden', 45, 'c')], start + 50000).totalMs, 33000)
assert.equal(assessmentAbsence([e('tab-hidden', 0, 'a')], start + 50000).ongoing, true)
assert.equal(assessmentAbsence([e('tab-hidden', 0, 'a')], start + 50000, new Date(start + 20000).toISOString()).totalMs, 20000)
assert.equal(assessmentAbsence([e('tab-hidden', 0, 'a')], start + 50000, new Date(start + 20000).toISOString()).ongoing, false)
assert.equal(assessmentAbsence([e('tab-hidden', 0)], start + 50000).unknownCount, 1)
assert.equal(assessmentAbsence([e('tab-hidden', 0)], start + 50000).totalMs, 0)
assert.equal(assessmentAbsence([e('tab-visible', 18, 'a')], start + 50000).totalMs, 0)
assert.equal(assessmentAbsence([e('tab-hidden', 0, 'a'), e('tab-hidden', 10, 'b'), e('tab-visible', 20, 'a'), e('tab-visible', 30, 'b')], start + 50000).totalMs, 30000)
assert.equal(violationCount(events), 2)
assert.equal(assessmentPenalty({ version: 2 }, events, 3).penaltyPoints, 50)
assert.deepEqual(visibilityMetadata('tab-visible', 'fake'), {})
assert.deepEqual(visibilityMetadata('manual-penalty', '00000000-0000-4000-8000-000000000001'), {})
assert.equal(visibilityMetadata('tab-hidden', '00000000-0000-4000-8000-000000000001').visibilityId, '00000000-0000-4000-8000-000000000001')
console.log('PASS: paired returns, ongoing/ended/unknown absence, overlap, deletion, no return penalty, metadata validation')
