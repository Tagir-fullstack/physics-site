import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { build } from 'esbuild'

const env = { ...process.env }, originalFetch = globalThis.fetch
Object.assign(process.env, { BILLING_MODE: 'sandbox', BILLING_STORAGE_READY: 'true', BILLING_CARD_KEY: '11'.repeat(32), BILLING_CALLBACK_KEY: 'c'.repeat(48), BILLING_SCHEDULER_SECRET: 'j'.repeat(48), EPAY_TEST_CLIENT_ID: 'fixture', EPAY_TEST_CLIENT_SECRET: 'fixture-secret', EPAY_TEST_TERMINAL_ID: 'fixture-terminal', EPAY_TEST_MONTH_PRICE_KZT: '100', BILLING_RECURRING_ENABLED: 'true' })
const order = { id: '00000000-0000-4000-8000-000000000001', invoice: '123456', user_id: 'user_basic', environment: 'sandbox', terminal: 'fixture-terminal', amount_minor: 10000, plan_id: 'pro-month', months: 1, recurring: false, kind: 'checkout', status: 'created', transaction_id: null, callback_hash: createHash('sha256').update('callback-fixture').digest('hex') }
let stored = { ...order }, bankResult = { resultCode: '102' }, calls = 0, granted = 0, created = 0, lookup = 0
const summary = async () => ({ enabled: true, subscription: null, orders: [{ id: stored.id, status: stored.status }] })
globalThis.__billingFixture = {
  billingSummary: summary,
  findOrder: async id => { lookup++; return id === stored.id ? stored : undefined },
  findInvoice: async invoice => invoice === stored.invoice ? stored : undefined,
  createOrder: async (user, plan, recurring) => { created++; assert.equal(user, order.user_id); assert.equal(plan.amountMinor, 10000); stored = { ...order, recurring }; return stored },
  checkoutReady: async () => { stored.status = 'pending'; return true },
  reserveCheck: async () => true,
  applyBankPayment: async (_order, payment) => { if (payment.state === 'CHARGE') { granted++; stored.status = 'paid' } },
  rejectUnpaidOrder: async () => { stored.status = 'failed' },
  cancelRenewal: async user => assert.equal(user, order.user_id),
  pendingOrders: async () => [], dueSubscriptions: async () => [], claimRenewal: async () => null,
  dispatchRenewal: async () => undefined, markDispatch: async () => {},
}
globalThis.fetch = async (url, init) => {
  calls++
  assert(String(url).startsWith('https://test-'), 'No live or external endpoints')
  if (String(url).includes('/oauth2/token')) return Response.json({ access_token: 'fixture-access', token_type: 'Bearer', expires_in: 7200 })
  assert.equal(init.method, undefined, 'No charge requests in this suite')
  assert(String(url).endsWith('/' + order.invoice))
  return Response.json(bankResult)
}
await mkdir('node_modules/.cache', { recursive: true })
try {
  await build({ entryPoints: ['api/_lib/billing/handler.ts'], bundle: true, platform: 'node', format: 'cjs', packages: 'external', outfile: 'node_modules/.cache/billing-security.cjs', plugins: [{ name: 'store-fixture', setup(b) {
    b.onResolve({ filter: /\/store\.js$/ }, () => ({ path: 'store', namespace: 'fixture' }))
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: `export const {${Object.keys(globalThis.__billingFixture).join(',')}}=globalThis.__billingFixture` }))
  } }] })
  const { handleBilling } = createRequire(import.meta.url)('../node_modules/.cache/billing-security.cjs')
  const checkout = { action: 'checkout', planId: 'pro-month', autoRenew: false, termsAccepted: true, privacyAccepted: true, legalVersion: 'epay-draft-2026-10-27', idempotencyKey: order.id }
  async function call(body = {}, options = {}) {
    let status = 200, payload
    const req = { method: options.method || 'POST', query: { billing: options.query || 'manage' }, headers: { host: 'physez.com', origin: 'https://physez.com', 'x-forwarded-proto': 'https', authorization: 'Bearer session-fixture', ...options.headers }, body }
    const res = { setHeader() {}, status(n) { status = n; return this }, json(v) { payload = v; return this } }
    await handleBilling(req, res, async () => options.user === null ? null : { userId: options.user || order.user_id, email: '', isPremium: false })
    return { status, payload }
  }
  assert.equal((await call(checkout, { user: null })).status, 401)
  for (const headers of [{ origin: 'https://evil.invalid' }, { origin: 'null' }, { 'sec-fetch-site': 'cross-site' }, { authorization: '' }]) assert.equal((await call(checkout, { headers })).status, 403)
  for (const body of [{ ...checkout, termsAccepted: false }, { ...checkout, privacyAccepted: false }, { ...checkout, legalVersion: 'forged' }, { ...checkout, autoRenew: true }, { ...checkout, planId: 'free' }, { ...checkout, idempotencyKey: '../../bad' }]) assert.equal((await call(body)).status, 400)
  assert.equal(calls, 0); assert.equal(created, 0)
  assert.equal((await call('x'.repeat(17000))).status, 400)
  assert.equal((await call({ action: 'verify', orderId: "' OR 1=1--" })).status, 400)
  assert.equal(lookup, 0)
  for (const action of ['verify', 'resumeCheckout']) assert.equal((await call({ action, orderId: order.id }, { user: 'user_other' })).status, 404)
  assert.equal(calls, 0)
  assert.equal((await call({ invoiceId: order.invoice, secret_hash: 'forged', code: 'ok', amount: 100, status: 'CHARGE' }, { query: 'callback' })).status, 401)
  assert.equal((await call({}, { query: 'worker', headers: { authorization: process.env.BILLING_SCHEDULER_SECRET } })).status, 401)
  assert.equal((await call({}, { query: 'worker', headers: { authorization: 'Bearer ' + process.env.BILLING_SCHEDULER_SECRET } })).status, 200)
  assert.equal(granted, 0)
  const result = await call({ ...checkout, amount: 1, currency: 'USD', invoice: '999999', userId: 'user_other', status: 'paid', isPremium: true, terminal: 'evil' })
  assert.equal(result.status, 201)
  assert.equal(result.payload.payment.amount, 100)
  assert.equal(result.payload.payment.currency, 'KZT')
  assert.equal(result.payload.payment.accountId, order.user_id)
  assert.equal(result.payload.payment.invoiceId, order.invoice)
  assert(!JSON.stringify(result.payload).includes('fixture-secret'))
  const resumed = await call({ action: 'resumeCheckout', orderId: order.id, amount: 1, invoiceId: '999999' })
  assert.equal(resumed.status, 200)
  assert.equal(resumed.payload.payment.invoiceId, order.invoice)
  assert.equal(created, 1, 'Resume never creates another order')
  bankResult = { resultCode: '107' }
  assert.equal((await call({ action: 'resumeCheckout', orderId: order.id })).status, 409)
  bankResult = { resultCode: '100', transaction: { id: 'fixture-transaction', invoiceID: order.invoice, amount: 100, currency: 'KZT', terminalID: order.terminal, accountID: order.user_id, statusName: 'AUTH' } }
  assert.equal((await call({ action: 'resumeCheckout', orderId: order.id })).status, 409)
  assert.equal(granted, 0)
  bankResult.transaction.statusName = 'CHARGE'
  bankResult.transaction.amount = 1
  assert.equal((await call({ invoiceId: order.invoice, secret_hash: 'callback-fixture' }, { query: 'callback' })).status, 503)
  assert.equal(granted, 0, 'Even a valid callback secret cannot bypass the bank amount check')
  bankResult.transaction.amount = 100
  assert.equal((await call({ action: 'verify', orderId: order.id })).status, 200)
  assert.equal(granted, 1)
  stored = { ...order, status: 'pending' }; bankResult = { resultCode: '101' }
  await call({ action: 'verify', orderId: order.id })
  assert.equal(stored.status, 'failed')
  stored = { ...order, environment: 'production' }
  const before = calls
  assert.equal((await call({ action: 'resumeCheckout', orderId: order.id })).status, 503)
  assert.equal(calls, before, 'No cross-environment bank calls')
  console.log('PASS: billing IDOR/CSRF/body limits/injection; server pricing and identity; callback forgery; scheduler auth; safe same-invoice resume; no AUTH/unknown grants; amount mismatch; rejection; sandbox/live isolation')
} finally {
  globalThis.fetch = originalFetch; delete globalThis.__billingFixture
  for (const key of Object.keys(process.env)) if (!(key in env)) delete process.env[key]
  Object.assign(process.env, env)
}
