// Real RSA JWT verification; all identity/database/network providers are isolated fixtures.
import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { createRequire } from 'node:module'
import { mkdir } from 'node:fs/promises'
import { build } from 'esbuild'
import { verifyToken } from '@clerk/backend'

const previous = { ...process.env }, originalFetch = globalThis.fetch
const host = 'pro-security.clerk.accounts.dev'
Object.assign(process.env, { VERCEL_ENV: 'production', CLERK_SECRET_KEY: 'sk_test_fixture', VITE_CLERK_PUBLISHABLE_KEY: 'pk_test_' + Buffer.from(host + '$').toString('base64'), ADMIN_EMAILS: 'owner@example.invalid', ADMIN_USER_IDS: '', ADMIN_USER_ID_SUFFIXES: '', OWNER_USER_IDS: 'user_owner' })
const pair = generateKeyPairSync('rsa', { modulusLength: 2048 })
const jwk = { ...pair.publicKey.export({ format: 'jwk' }), kid: 'fixture-key', use: 'sig', alg: 'RS256' }
const fixture = { user: { publicMetadata: {}, privateMetadata: {}, unsafeMetadata: {}, emailAddresses: [], primaryEmailAddressId: '' }, paid: false, revoked: false, metadataWrites: 0 }
globalThis.__proFixture = fixture
globalThis.__proSdk = { verifyToken }
globalThis.fetch = async input => {
  assert.equal(String(input), `https://${host}/.well-known/jwks.json`, 'No external network allowed')
  return Response.json({ keys: [jwk] })
}
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
function token(overrides = {}, header = {}) {
  const now = Math.floor(Date.now() / 1000)
  const data = encode({ alg: 'RS256', kid: jwk.kid, typ: 'JWT', ...header }) + '.' + encode({ sub: 'user_basic', sid: 'sess_fixture', iss: `https://${host}`, azp: 'https://physez.com', iat: now - 1, nbf: now - 1, exp: now + 300, ...overrides })
  return data + '.' + sign('RSA-SHA256', Buffer.from(data), pair.privateKey).toString('base64url')
}
await mkdir('node_modules/.cache', { recursive: true })
try {
  await build({ stdin: { contents: `export * from './api/_lib/auth.ts'; export {default as account} from './api/account.ts'; export {default as teacher} from './api/teacher-platform.ts'; export {default as upload} from './api/test-upload.ts'; export {default as template} from './api/test-template.ts'`, resolveDir: process.cwd() }, bundle: true, platform: 'node', format: 'cjs', packages: 'external', outfile: 'node_modules/.cache/pro-security.cjs', plugins: [{ name: 'isolation', setup(b) {
    b.onResolve({ filter: /(?:@clerk\/backend|\/(?:env|db|accountRevocation|educationOwner|education|testWorkbook)\.js|\/billing\/(?:store|handler)\.js)$/ }, args => ({ path: args.path, namespace: 'fixture' }))
    b.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => {
      let contents = ''
      if (path === '@clerk/backend') contents = `export const {verifyToken}=globalThis.__proSdk; export const createClerkClient=()=>({users:{getUser:async id=>({...globalThis.__proFixture.user,id}),updateUserMetadata:async()=>{globalThis.__proFixture.metadataWrites++}}})`
      else if (path.endsWith('/env.js')) contents = ''
      else if (path.endsWith('/db.js')) contents = `export const hasDatabaseConfig=true;export const db=new Proxy({}, {get(){throw Error('Unauthorized database access')}});export const schema={}`
      else if (path.endsWith('/accountRevocation.js')) contents = `export const isAccountRevoked=async()=>globalThis.__proFixture.revoked`
      else if (path.endsWith('/store.js')) contents = `export const billingHasPremium=async()=>globalThis.__proFixture.paid`
      else if (path.endsWith('/handler.js')) contents = `export function handleBilling(){throw Error('Billing tested separately')}`
      else if (path.endsWith('/educationOwner.js')) contents = `export const educationOwner=async u=>u`
      else if (path.endsWith('/education.js')) contents = `export const canTeach=async()=>true;export function handleEducation(){throw Error('Unexpected education request')}`
      else if (path.endsWith('/testWorkbook.js')) contents = `export const createTestTemplate=async()=>Buffer.from('fixture');export function parseTestWorkbook(){throw Error('Unauthorized file parsing')}`
      return { contents }
    })
  } }] })
  const api = createRequire(import.meta.url)('../node_modules/.cache/pro-security.cjs')
  const request = (jwt = token()) => ({ headers: { authorization: `Bearer ${jwt}`, host: 'physez.com', origin: 'https://physez.com' }, cookies: {}, query: {}, method: 'GET' })
  async function call(handler, req = request()) {
    let status = 200, body
    const res = { setHeader() {}, status(n) { status = n; return this }, json(v) { body = v; return this }, send(v) { body = v; return this } }
    await handler(req, res)
    return { status, body }
  }
  assert.equal((await api.getClerkUser(request())).isPremium, false)
  for (const forged of ['bad', token({}, { alg: 'none' }), token({ exp: 1 }), token({ iss: 'https://attacker.invalid' }), token({ azp: 'https://attacker.invalid' }), token({ sub: { userId: 'user_owner' } }), token().slice(0, -16) + 'abcdefghijklmnop']) {
    assert.equal(await api.getClerkUser(request(forged)), null, 'Forged/expired/wrong-origin JWT rejected')
  }
  fixture.user.unsafeMetadata = { plan: 'pro', isPremium: true, role: 'admin', accessRole: 'admin', subscription: { plan: 'pro', status: 'active' } }
  const basic = await api.getClerkUser(request(token({ isPremium: true, role: 'admin', publicMetadata: { plan: 'pro' } })))
  assert.equal(basic.isPremium, false); assert.equal(api.isAdmin(basic), false)
  for (const status of ['canceled', 'cancelled', 'expired', 'inactive', 'past_due', 'unpaid', 'unexpected']) assert.equal(api.premiumFromMetadata({ plan: 'pro', subscriptionStatus: status }), false)
  assert.equal(api.premiumFromMetadata({ plan: 'pro', premiumUntil: '2000-01-01' }), false)
  assert.equal(api.premiumFromMetadata({ plan: 'pro', premiumUntil: 'bad-date' }), false)
  assert.equal(api.premiumFromMetadata({ plan: 'pro' }), true, 'Legacy grants preserved')
  fixture.user.emailAddresses = [{ id: 'mail', emailAddress: 'owner@example.invalid', verification: { status: 'unverified' } }]
  fixture.user.primaryEmailAddressId = 'mail'
  assert.equal(api.isAdmin(await api.getClerkUser(request())), false, 'Unverified admin email cannot grant access')
  fixture.user.emailAddresses[0].verification.status = 'verified'
  assert.equal(api.isAdmin(await api.getClerkUser(request())), true, 'Verified legacy administrator still works')
  fixture.user.emailAddresses[0].verification.status = 'unverified'
  for (const [handler, method] of [[api.teacher, 'GET'], [api.upload, 'POST'], [api.template, 'GET']]) {
    assert.equal((await call(handler, { ...request(), method, body: { isPremium: true, plan: 'pro', userId: 'user_owner' }, query: { isPremium: 'true', plan: 'pro' } })).status, 403)
    assert.equal((await call(handler, { ...request('forged'), method })).status, 401)
  }
  assert.equal((await call(api.account, { ...request(), method: 'POST', body: { userId: 'user_basic', role: 'admin', isPremium: true } })).status, 403)
  assert.equal(fixture.metadataWrites, 0)
  const ownerRequest = request(token({ sub: 'user_owner' }))
  ownerRequest.headers.origin = 'https://attacker.invalid'
  assert.equal((await call(api.account, { ...ownerRequest, method: 'POST', body: { userId: 'user_basic', role: 'admin' } })).status, 403)
  fixture.paid = true
  assert.equal((await call(api.account)).body.isPremium, true, 'Confirmed server entitlement works')
  fixture.paid = false
  assert.equal((await call(api.account)).body.isPremium, false, 'Revocation is immediate on the next request')
  fixture.revoked = true
  assert.equal(await api.getClerkUser(request()), null)
  console.log('PASS: RSA JWT forgery/expiry/issuer/origin; unsafe metadata/claims/body/query spoofing; unverified admin email; expired legacy PRO; protected API direct calls; role escalation/CSRF; entitlement revocation')
} finally {
  globalThis.fetch = originalFetch
  delete globalThis.__proFixture; delete globalThis.__proSdk
  for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key]
  Object.assign(process.env, previous)
}
