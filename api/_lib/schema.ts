import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  pgTable,
  pgEnum,
  serial,
  varchar,
  text,
  timestamp,
  boolean,
  jsonb,
  uuid,
  integer,
  smallint,
  doublePrecision,
  date,
  index,
  uniqueIndex,
  primaryKey,
  foreignKey,
  check,
  pgSequence,
} from 'drizzle-orm/pg-core'

// Additive billing schema; apply with scripts/setup-billing.mjs after review.
// Accounts remain in Clerk. Sandbox never grants production entitlements.
export const billingInvoiceSequence = pgSequence('billing_invoice_seq', { startWith: 100000, minValue: 100000, maxValue: 999999, cycle: false })
export const billingSubscriptions = pgTable('billing_subscriptions', {
  userId: varchar('user_id', { length: 128 }).notNull(),
  environment: varchar('environment', { length: 16 }).notNull(),
  planId: varchar('plan_id', { length: 32 }),
  amountMinor: integer('amount_minor'),
  months: smallint('months'),
  paidThrough: timestamp('paid_through', { withTimezone: true }),
  autoRenew: boolean('auto_renew').notNull().default(false),
  cardCipher: text('card_cipher'),
  cancelVersion: integer('cancel_version').notNull().default(0),
  consentVersion: varchar('consent_version', { length: 64 }),
  consentAt: timestamp('consent_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  primaryKey({ columns: [t.userId, t.environment] }),
  check('billing_subscriptions_environment_check', sql`${t.environment} in ('sandbox','production')`),
  check('billing_subscriptions_amount_minor_check', sql`${t.amountMinor}>0`),
  check('billing_subscriptions_months_check', sql`${t.months} in (1,12)`),
  index('billing_due').on(t.paidThrough).where(sql`${t.autoRenew}`),
])
export const billingOrders = pgTable('billing_orders', {
  id: uuid('id').primaryKey(),
  userId: varchar('user_id', { length: 128 }).notNull(),
  environment: varchar('environment', { length: 16 }).notNull(),
  invoice: varchar('invoice', { length: 6 }).notNull().unique().default(sql`nextval('billing_invoice_seq')::text`),
  terminal: varchar('terminal', { length: 128 }).notNull(),
  planId: varchar('plan_id', { length: 32 }).notNull(),
  amountMinor: integer('amount_minor').notNull(),
  months: smallint('months').notNull(),
  recurring: boolean('recurring').notNull(),
  kind: varchar('kind', { length: 16 }).notNull(),
  cycleKey: varchar('cycle_key', { length: 128 }).notNull(),
  idempotencyKey: uuid('idempotency_key').notNull(),
  status: varchar('status', { length: 24 }).notNull().default('created'),
  callbackHash: varchar('callback_hash', { length: 64 }).notNull(),
  cancelVersion: integer('cancel_version').notNull(),
  legalVersion: varchar('legal_version', { length: 64 }).notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }).notNull().defaultNow(),
  transactionId: varchar('transaction_id', { length: 128 }),
  grantStarts: timestamp('grant_starts', { withTimezone: true }),
  grantEnds: timestamp('grant_ends', { withTimezone: true }),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  foreignKey({ columns: [t.userId, t.environment], foreignColumns: [billingSubscriptions.userId, billingSubscriptions.environment] }),
  uniqueIndex('billing_orders_user_id_environment_idempotency_key_key').on(t.userId, t.environment, t.idempotencyKey),
  uniqueIndex('billing_orders_user_id_environment_cycle_key_key').on(t.userId, t.environment, t.cycleKey),
  uniqueIndex('billing_orders_environment_transaction_id_key').on(t.environment, t.transactionId),
  uniqueIndex('billing_one_pending').on(t.userId, t.environment).where(sql`${t.status} in ('created','pending','dispatching','unknown','requires_action')`),
  index('billing_entitlements').on(t.userId, t.environment, t.grantEnds).where(sql`${t.status}='paid'`),
  check('billing_orders_environment_check', sql`${t.environment} in ('sandbox','production')`),
  check('billing_orders_invoice_check', sql`${t.invoice} ~ '^[0-9]{6}$'`),
  check('billing_orders_amount_minor_check', sql`${t.amountMinor}>0`),
  check('billing_orders_months_check', sql`${t.months} in (1,12)`),
  check('billing_orders_kind_check', sql`${t.kind} in ('checkout','renewal')`),
  check('billing_orders_status_check', sql`${t.status} in ('created','pending','dispatching','unknown','requires_action','paid','failed','cancelled','refunded')`),
])

export const userRoleEnum = pgEnum('user_role', ['student', 'teacher', 'admin'])
export const verificationStatusEnum = pgEnum('verification_status', [
  'none',
  'pending',
  'verified',
  'rejected',
])
export const commentStatusEnum = pgEnum('comment_status', [
  'auto_approved',
  'pending',
  'approved',
  'rejected',
])

export const revokedClerkAccounts = pgTable('revoked_clerk_accounts', {
  userId: varchar('user_id', { length: 128 }).primaryKey(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }).notNull().defaultNow(),
})

export const studentProfiles = pgTable('student_profiles', {
  id: uuid('id').primaryKey().defaultRandom(),
  variantNumber: serial('variant_number').notNull().unique(),
  mergedInto: uuid('merged_into').references((): AnyPgColumn => studentProfiles.id),
  clerkId: varchar('clerk_id', { length: 64 }).unique(),
  lastName: varchar('last_name', { length: 60 }).notNull(),
  firstName: varchar('first_name', { length: 60 }).notNull(),
  group: varchar('student_group', { length: 60 }).notNull(),
  identityKey: varchar('identity_key', { length: 64 }).notNull().unique(),
  recoveryHash: varchar('recovery_hash', { length: 64 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})
export const electrostaticsSubmissions = pgTable('electrostatics_submissions', {
  id: uuid('id').primaryKey(),
  studentId: uuid('student_id').notNull().references(() => studentProfiles.id, { onDelete: 'cascade' }),
  variantNumber: integer('variant_number').notNull(),
  parameters: jsonb('parameters').notNull(),
  notebook: jsonb('notebook').notNull(),
  snapshotHash: varchar('snapshot_hash', { length: 64 }).notNull(),
  status: varchar('status', { length: 16 }).notNull().default('submitted'),
  reviewComment: text('review_comment').notNull().default(''),
  reviewedBy: varchar('reviewed_by', { length: 128 }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  reviewVersion: integer('review_version').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('electrostatics_submissions_student_created_idx').on(t.studentId, t.createdAt, t.id), check('electrostatics_status_check', sql`${t.status} in ('submitted','accepted','revision')`)])

export const capacitanceSubmissions = pgTable('capacitance_submissions', {
  id: uuid('id').primaryKey(),
  studentId: uuid('student_id').notNull().references(() => studentProfiles.id, { onDelete: 'cascade' }),
  variant: jsonb('variant').notNull(),
  notebook: jsonb('notebook').notNull(),
  grade: jsonb('grade').notNull(),
  status: varchar('status', { length: 16 }).notNull().default('submitted'),
  comment: text('comment').notNull().default(''),
  reviewVersion: integer('review_version').notNull().default(0),
  reviewedBy: varchar('reviewed_by', { length: 128 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('capacitance_student_created_idx').on(t.studentId, t.createdAt, t.id), check('capacitance_submissions_status_check', sql`${t.status} in ('submitted','accepted','revision')`)])

export const oberbeckVariants = pgTable('oberbeck_variants', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').notNull().unique().references(() => studentProfiles.id),
  code: varchar('code', { length: 16 }).notNull().unique(),
  fingerprint: varchar('fingerprint', { length: 160 }).notNull().unique(),
  parameters: jsonb('parameters').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const studentRecoveryLinks = pgTable('student_recovery_links', {
  id: uuid('id').primaryKey().defaultRandom(),
  studentId: uuid('student_id').notNull().references(() => studentProfiles.id, { onDelete: 'cascade' }),
  tokenHash: varchar('token_hash', { length: 64 }).notNull(),
  issuedBy: varchar('issued_by', { length: 64 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  redeemedAt: timestamp('redeemed_at', { withTimezone: true }),
  revokedAt: timestamp('revoked_at', { withTimezone: true }),
}, t => ({ studentIdx: index('student_recovery_links_student_idx').on(t.studentId) }))

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clerkId: varchar('clerk_id', { length: 64 }).notNull().unique(),
    email: varchar('email', { length: 255 }).notNull(),
    displayName: varchar('display_name', { length: 255 }),
    avatarUrl: text('avatar_url'),
    role: userRoleEnum('role').notNull().default('student'),
    verificationStatus: verificationStatusEnum('verification_status')
      .notNull()
      .default('none'),
    school: varchar('school', { length: 255 }),
    city: varchar('city', { length: 120 }),
    subject: varchar('subject', { length: 120 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    clerkIdx: uniqueIndex('users_clerk_id_idx').on(t.clerkId),
    emailIdx: index('users_email_idx').on(t.email),
    roleIdx: index('users_role_idx').on(t.role),
  })
)

export const teacherVerifications = pgTable(
  'teacher_verifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    documentUrl: text('document_url').notNull(),
    documentType: varchar('document_type', { length: 64 }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow(),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    reviewNote: text('review_note'),
  },
  (t) => ({
    userIdx: index('teacher_verifications_user_idx').on(t.userId),
  })
)

export const comments = pgTable(
  'comments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    animationSlug: varchar('animation_slug', { length: 128 }).notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id'),
    body: text('body').notNull(),
    status: commentStatusEnum('status').notNull().default('pending'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    editedAt: timestamp('edited_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => ({
    animationIdx: index('comments_animation_idx').on(t.animationSlug),
    userIdx: index('comments_user_idx').on(t.userId),
    parentIdx: index('comments_parent_idx').on(t.parentId),
    statusIdx: index('comments_status_idx').on(t.status),
  })
)

export const commentReports = pgTable(
  'comment_reports',
  {
    id: serial('id').primaryKey(),
    commentId: uuid('comment_id')
      .notNull()
      .references(() => comments.id, { onDelete: 'cascade' }),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  },
  (t) => ({
    commentIdx: index('comment_reports_comment_idx').on(t.commentId),
  })
)

export const moderationLog = pgTable(
  'moderation_log',
  {
    id: serial('id').primaryKey(),
    commentId: uuid('comment_id')
      .notNull()
      .references(() => comments.id, { onDelete: 'cascade' }),
    provider: varchar('provider', { length: 64 }).notNull(),
    flagged: boolean('flagged').notNull(),
    categories: jsonb('categories'),
    scores: jsonb('scores'),
    action: varchar('action', { length: 32 }).notNull(),
    reviewerId: uuid('reviewer_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    commentIdx: index('moderation_log_comment_idx').on(t.commentId),
  })
)

export const ktpLanguageEnum = pgEnum('ktp_language', ['ru', 'kk'])

export const ktp = pgTable(
  'ktp',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    grade: smallint('grade').notNull(),
    language: ktpLanguageEnum('language').notNull().default('ru'),
    academicYear: varchar('academic_year', { length: 16 }),
    title: varchar('title', { length: 255 }).notNull(),
    hoursPerWeek: smallint('hours_per_week'),
    totalHours: smallint('total_hours'),
    sourceUrl: text('source_url'),
    sourceFilename: varchar('source_filename', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    gradeIdx: index('ktp_grade_idx').on(t.grade),
  })
)

export const ktpLessons = pgTable(
  'ktp_lessons',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ktpId: uuid('ktp_id')
      .notNull()
      .references(() => ktp.id, { onDelete: 'cascade' }),
    orderNo: integer('order_no').notNull(),
    quarter: smallint('quarter'),
    section: text('section'),
    topic: text('topic'),
    objectives: text('objectives'),
    hours: smallint('hours'),
    plannedDate: varchar('planned_date', { length: 128 }),
    notes: text('notes'),
  },
  (t) => ({
    ktpIdx: index('ktp_lessons_ktp_idx').on(t.ktpId),
    orderIdx: uniqueIndex('ktp_lessons_ktp_order_idx').on(t.ktpId, t.orderNo),
  })
)

export const assessmentPeriods = pgTable('assessment_periods', {
  key: varchar('key', { length: 64 }).primaryKey(),
  testId: varchar('test_id', { length: 64 }).notNull(),
  name: varchar('name', { length: 120 }).notNull(),
  maxPointsTenths: integer('max_points_tenths').notNull().default(20),
  active: boolean('active').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  archivedAt: timestamp('archived_at', { withTimezone: true }),
}, t => ({ activeTestIdx: uniqueIndex('assessment_periods_active_test_idx').on(t.testId).where(sql`${t.active} = true`) }))

export const assessmentAccessSettings = pgTable('assessment_access_settings', {
  periodKey: varchar('period_key', { length: 64 }).primaryKey().references(() => assessmentPeriods.key),
  sessionsRequired: boolean('sessions_required').notNull().default(true),
  revealAt: timestamp('reveal_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
})
export const assessmentSessions = pgTable('assessment_sessions', {
  id: uuid('id').primaryKey().defaultRandom(), periodKey: varchar('period_key', { length: 64 }).notNull().references(() => assessmentPeriods.key),
  testId: varchar('test_id', { length: 64 }).notNull(), name: varchar('name', { length: 120 }).notNull(), code: varchar('code', { length: 12 }).notNull().unique(),
  opensAt: timestamp('opens_at', { withTimezone: true }).notNull(), startsAt: timestamp('starts_at', { withTimezone: true }).notNull(), endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  durationMinutes: integer('duration_minutes').notNull(), endedAt: timestamp('ended_at', { withTimezone: true }), createdBy: varchar('created_by', { length: 64 }).notNull(), createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})
export const assessmentParticipants = pgTable('assessment_participants', {
  id: uuid('id').primaryKey().defaultRandom(), sessionId: uuid('session_id').notNull().references(() => assessmentSessions.id, { onDelete: 'cascade' }),
  student: jsonb('student').notNull(), identityHash: varchar('identity_hash', { length: 64 }).notNull(), clerkUserId: varchar('clerk_user_id', { length: 64 }), tokenHash: varchar('token_hash', { length: 64 }).notNull(),
  status: varchar('status', { length: 16 }).notNull(), joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(), decidedAt: timestamp('decided_at', { withTimezone: true }), decidedBy: varchar('decided_by', { length: 64 }),
  extraSeconds: integer('extra_seconds').notNull().default(0), extensionReason: varchar('extension_reason', { length: 300 }),
}, t => ({ identityIdx: uniqueIndex('assessment_participants_identity_idx').on(t.sessionId, t.identityHash), accountIdx: uniqueIndex('assessment_participants_account_idx').on(t.sessionId, t.clerkUserId).where(sql`${t.clerkUserId} is not null`) }))

export const assessmentAttempts = pgTable(
  'assessment_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assessmentKey: varchar('assessment_key', { length: 64 }).notNull(),
    clerkUserId: varchar('clerk_user_id', { length: 64 }).notNull(),
    variantCode: varchar('variant_code', { length: 16 }).notNull(),
    variantFingerprint: varchar('variant_fingerprint', { length: 255 }).notNull(),
    variantData: jsonb('variant_data').notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    answers: jsonb('answers'),
    score: smallint('score'),
    violations: jsonb('violations'),
  },
  (t) => ({
    userAssessmentIdx: uniqueIndex('assessment_attempts_user_key_idx').on(
      t.clerkUserId,
      t.assessmentKey
    ),
    variantCodeIdx: uniqueIndex('assessment_attempts_variant_code_idx').on(t.variantCode),
    fingerprintIdx: uniqueIndex('assessment_attempts_fingerprint_idx').on(
      t.variantFingerprint
    ),
  })
)

export const teacherClasses = pgTable(
  'teacher_classes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerClerkId: varchar('owner_clerk_id', { length: 64 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    subject: varchar('subject', { length: 120 }),
    inviteCode: varchar('invite_code', { length: 12 }).notNull(),
    archived: boolean('archived').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    ownerIdx: index('teacher_classes_owner_idx').on(t.ownerClerkId),
    inviteIdx: uniqueIndex('teacher_classes_invite_idx').on(t.inviteCode),
  })
)

export const classStudents = pgTable(
  'class_students',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    classId: uuid('class_id').notNull().references(() => teacherClasses.id, { onDelete: 'cascade' }),
    lastName: varchar('last_name', { length: 60 }).notNull(),
    firstName: varchar('first_name', { length: 60 }).notNull(),
    groupName: varchar('group_name', { length: 40 }).notNull(),
    normalizedIdentity: varchar('normalized_identity', { length: 180 }).notNull(),
    joinTokenHash: varchar('join_token_hash', { length: 64 }).notNull(),
    active: boolean('active').notNull().default(true),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    classIdx: index('class_students_class_idx').on(t.classId),
    identityIdx: uniqueIndex('class_students_identity_idx').on(t.classId, t.normalizedIdentity),
    tokenIdx: uniqueIndex('class_students_token_idx').on(t.joinTokenHash),
  })
)

export const educationProfiles = pgTable('education_profiles', {
  userId: varchar('user_id', { length: 128 }).primaryKey(),
  role: varchar('role', { length: 16 }).notNull(),
  universityId: varchar('university_id', { length: 80 }).notNull(),
  institution: varchar('institution', { length: 255 }).notNull(),
  displayName: varchar('display_name', { length: 200 }).notNull(),
  firstName: varchar('first_name', { length: 60 }).notNull(),
  lastName: varchar('last_name', { length: 60 }).notNull(),
  groupName: varchar('group_name', { length: 60 }),
  teacherStatus: varchar('teacher_status', { length: 16 }).notNull().default('pending'),
  department: varchar('department', { length: 160 }),
  verificationNote: varchar('verification_note', { length: 500 }),
  reviewedBy: varchar('reviewed_by', { length: 128 }),
  reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
  defaultClassId: uuid('default_class_id').references(() => teacherClasses.id, { onDelete: 'set null' }),
  teacherUserId: varchar('teacher_user_id', { length: 128 }),
  mergedIntoUserId: varchar('merged_into_user_id', { length: 128 }).references((): AnyPgColumn => educationProfiles.userId),
  classStudentId: uuid('class_student_id').references(() => classStudents.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('education_directory_idx').on(t.universityId, t.role), check('education_role_check', sql`${t.role} in ('student','teacher')`)])

export const teacherTests = pgTable(
  'teacher_tests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerClerkId: varchar('owner_clerk_id', { length: 64 }).notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description'),
    language: varchar('language', { length: 8 }).notNull().default('ru'),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    durationMinutes: smallint('duration_minutes').notNull().default(50),
    calculatorAllowed: boolean('calculator_allowed').notNull().default(true),
    shuffleQuestions: boolean('shuffle_questions').notNull().default(false),
    version: integer('version').notNull().default(1),
    sourceFilename: varchar('source_filename', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
  },
  (t) => ({
    ownerIdx: index('teacher_tests_owner_idx').on(t.ownerClerkId),
    statusIdx: index('teacher_tests_status_idx').on(t.status),
  })
)

export const testQuestions = pgTable(
  'test_questions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    testId: uuid('test_id').notNull().references(() => teacherTests.id, { onDelete: 'cascade' }),
    orderNo: integer('order_no').notNull(),
    section: varchar('section', { length: 160 }),
    difficulty: varchar('difficulty', { length: 20 }),
    kind: varchar('kind', { length: 20 }).notNull(),
    prompt: text('prompt').notNull(),
    points: smallint('points').notNull().default(1),
    config: jsonb('config').notNull(),
  },
  (t) => ({
    testIdx: index('test_questions_test_idx').on(t.testId),
    orderIdx: uniqueIndex('test_questions_order_idx').on(t.testId, t.orderNo),
  })
)

export const testAssignments = pgTable(
  'test_assignments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    testId: uuid('test_id').notNull().references(() => teacherTests.id, { onDelete: 'cascade' }),
    classId: uuid('class_id').notNull().references(() => teacherClasses.id, { onDelete: 'cascade' }),
    ownerClerkId: varchar('owner_clerk_id', { length: 64 }).notNull(),
    active: boolean('active').notNull().default(true),
    opensAt: timestamp('opens_at', { withTimezone: true }),
    closesAt: timestamp('closes_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    ownerIdx: index('test_assignments_owner_idx').on(t.ownerClerkId),
    classIdx: index('test_assignments_class_idx').on(t.classId),
    uniqueAssignmentIdx: uniqueIndex('test_assignments_test_class_idx').on(t.testId, t.classId),
  })
)

export const teacherTestAttempts = pgTable(
  'teacher_test_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    assignmentId: uuid('assignment_id').notNull().references(() => testAssignments.id, { onDelete: 'cascade' }),
    studentId: uuid('student_id').notNull().references(() => classStudents.id, { onDelete: 'cascade' }),
    variantCode: varchar('variant_code', { length: 16 }).notNull(),
    variantData: jsonb('variant_data').notNull(),
    answers: jsonb('answers'),
    score: integer('score'),
    maxScore: integer('max_score').notNull(),
    violations: jsonb('violations'),
    startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
  },
  (t) => ({
    assignmentIdx: index('teacher_test_attempts_assignment_idx').on(t.assignmentId),
    studentIdx: index('teacher_test_attempts_student_idx').on(t.studentId),
    assignmentStudentIdx: uniqueIndex('teacher_test_attempts_assignment_student_idx').on(t.assignmentId, t.studentId),
    variantIdx: uniqueIndex('teacher_test_attempts_variant_idx').on(t.variantCode),
  })
)

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Comment = typeof comments.$inferSelect
export type NewComment = typeof comments.$inferInsert
export type TeacherVerification = typeof teacherVerifications.$inferSelect
export type Ktp = typeof ktp.$inferSelect
export type NewKtp = typeof ktp.$inferInsert
export type KtpLesson = typeof ktpLessons.$inferSelect
export type NewKtpLesson = typeof ktpLessons.$inferInsert
export type AssessmentAttempt = typeof assessmentAttempts.$inferSelect
export type TeacherClass = typeof teacherClasses.$inferSelect
export type ClassStudent = typeof classStudents.$inferSelect
export type TeacherTest = typeof teacherTests.$inferSelect
export type TestQuestion = typeof testQuestions.$inferSelect
export type TestAssignment = typeof testAssignments.$inferSelect
export type TeacherTestAttempt = typeof teacherTestAttempts.$inferSelect

// Legacy instrument quota table retained for existing deployments; local simulation no longer uses it.
export const electrostaticsInstrumentQuotas = pgTable('electrostatics_instrument_quotas', {
  identityHash: varchar('identity_hash', {length:64}).primaryKey(),
  tokens: doublePrecision('tokens').notNull(),
  updatedAt: timestamp('updated_at', {withTimezone:true}).notNull(),
  day: date('day').notNull(),
  measurements: integer('measurements').notNull(),
}, table=>[
  check('electrostatics_instrument_quotas_tokens_check',sql`${table.tokens} >= 0 and ${table.tokens} <= 12`),
  check('electrostatics_instrument_quotas_measurements_check',sql`${table.measurements} between 0 and 5000`),
])

// Lab 7 discussion only. Private submissions are stored separately.
export const capacitanceCommentModeration=pgTable('capacitance_comment_moderation',{
 userId:varchar('user_id',{length:128}).primaryKey(),authorName:varchar('author_name',{length:255}).notNull(),
 warnings:smallint('warnings').notNull().default(0),blocked:boolean('blocked').notNull().default(false),
 lastPostAt:timestamp('last_post_at',{withTimezone:true}),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[check('capacitance_comment_moderation_warnings_check',sql`${t.warnings} between 0 and 3`)])
export const capacitanceCommentAttempts=pgTable('capacitance_comment_attempts',{
 userId:varchar('user_id',{length:128}).notNull().references(()=>capacitanceCommentModeration.userId,{onDelete:'cascade'}),
 requestId:uuid('request_id').notNull(),contentHash:varchar('content_hash',{length:64}).notNull(),rejected:boolean('rejected').notNull(),processed:boolean('processed').notNull().default(false),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[primaryKey({columns:[t.userId,t.requestId]})])
export const capacitanceComments=pgTable('capacitance_comments',{
 id:uuid('id').primaryKey(),userId:varchar('user_id',{length:128}).notNull().references(()=>capacitanceCommentModeration.userId,{onDelete:'cascade'}),
 authorName:varchar('author_name',{length:255}).notNull(),content:text('content').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('capacitance_comments_recent').on(t.createdAt,t.id),uniqueIndex('capacitance_comments_user_id_id_key').on(t.userId,t.id),check('capacitance_comments_content_check',sql`char_length(${t.content}) between 2 and 1500`)])
