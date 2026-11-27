import './env.js'
import { activeLiteUntil } from '../../src/lib/lite.js'
import { createPublicKey } from 'node:crypto'
import { createClerkClient, verifyToken } from '@clerk/backend'
import type { VercelRequest } from '@vercel/node'
import { isAccountRevoked } from './accountRevocation.js'
import { billingHasPremium } from './billing/store.js'
import { metric } from '@vercel/functions'

const CLERK_SECRET_KEY = process.env.CLERK_SECRET_KEY
const CLERK_PUBLISHABLE_KEY = process.env.VITE_CLERK_PUBLISHABLE_KEY
const clerk = CLERK_SECRET_KEY ? createClerkClient({ secretKey: CLERK_SECRET_KEY }) : null

const adminEmails = (process.env.ADMIN_EMAILS || '')
  .split(',')
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean)

const adminUserIds = (process.env.ADMIN_USER_IDS || '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean)

const adminUserIdSuffixes = (process.env.ADMIN_USER_ID_SUFFIXES || '')
  .split(',')
  .map((id) => id.trim())
  .filter(Boolean)

const clerkFrontendHost = (() => {
  if (!CLERK_PUBLISHABLE_KEY) return ''
  try {
    return Buffer.from(
      CLERK_PUBLISHABLE_KEY.replace(/^pk_(?:test|live)_/, ''),
      'base64'
    ).toString('utf8').replace(/\$+$/, '')
  } catch {
    return ''
  }
})()

let cachedJwtKey: { kid: string; pem: string; expiresAt: number } | null = null

function tokenKid(token: string) {
  try {
    const header = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8')) as Record<string, unknown>
    return header.alg === 'RS256' && typeof header.kid === 'string' ? header.kid : ''
  } catch {
    return ''
  }
}

async function jwtKeyFor(token: string) {
  const kid = tokenKid(token)
  if (!kid || !clerkFrontendHost) return ''
  if (cachedJwtKey?.kid === kid && cachedJwtKey.expiresAt > Date.now()) return cachedJwtKey.pem

  const response = await fetch(`https://${clerkFrontendHost}/.well-known/jwks.json`, { redirect: 'error', signal: AbortSignal.timeout(8000) })
  if (!response.ok) throw new Error('Could not load Clerk JWKS')
  const body = await response.json() as { keys?: Array<JsonWebKey & { kid?: string; kty?: string }> }
  const jwk = body.keys?.find((key) => key.kid === kid && key.kty === 'RSA')
  if (!jwk) throw new Error('Clerk signing key not found')
  const pem = createPublicKey({ key: jwk as import('node:crypto').JsonWebKey, format: 'jwk' })
    .export({ type: 'spki', format: 'pem' })
    .toString()
  cachedJwtKey = { kid, pem, expiresAt: Date.now() + 60 * 60 * 1000 }
  return pem
}

async function verifyClerkToken(token: string) {
  if (clerkFrontendHost) {
    const jwtKey = await jwtKeyFor(token)
    if (!jwtKey) throw new Error('Invalid Clerk token header')
    const payload = await verifyToken(token, {
        jwtKey,
        authorizedParties: process.env.VERCEL_ENV === 'production'
          ? ['https://physez.com', 'https://www.physez.com'] : undefined,
      })
    if (payload.iss !== `https://${clerkFrontendHost}`) throw new Error('Unexpected Clerk issuer')
    return payload
  }
  if (!CLERK_SECRET_KEY) throw new Error('Clerk verification is not configured')
  return verifyToken(token, { secretKey: CLERK_SECRET_KEY, authorizedParties: process.env.VERCEL_ENV === 'production' ? ['https://physez.com', 'https://www.physez.com'] : undefined })
}

export type ClerkUser = {
  userId: string
  email: string
  isPremium: boolean
  liteUntil?: string | null
  accessRole?: 'admin' | 'user'
  previewMode?: 'basic' | 'lite'
}

export function isOwner(user: ClerkUser | null): boolean {
  return Boolean(user && !user.previewMode && (process.env.OWNER_USER_IDS || '').split(',').map(id => id.trim()).includes(user.userId))
}

export function premiumFromMetadata(...sources: Array<Record<string, unknown> | null | undefined>) {
  const metadata = Object.assign({}, ...sources.filter(Boolean)) as Record<string, unknown>
  const subscription = metadata.subscription
  const subscriptionData = subscription && typeof subscription === 'object'
    ? subscription as Record<string, unknown>
    : null
  const plan = String(metadata.plan ?? subscriptionData?.plan ?? '').toLowerCase()
  const status = String(metadata.subscriptionStatus ?? subscriptionData?.status ?? 'active').toLowerCase()
  const expiresAt = metadata.premiumUntil ?? subscriptionData?.expiresAt ?? subscriptionData?.currentPeriodEnd
  const validPeriod = expiresAt === undefined || typeof expiresAt === 'string' && Number.isFinite(Date.parse(expiresAt)) && Date.parse(expiresAt) > Date.now()
  return ['pro', 'premium', 'teacher'].includes(plan) && ['active', 'trial', 'trialing'].includes(status) && validPeriod
}

async function resolveClerkUser(req: VercelRequest): Promise<ClerkUser | null> {
  const auth = req.headers.authorization
  const bearerToken = auth?.startsWith('Bearer ') ? auth.slice(7) : ''
  const cookieToken = typeof req.cookies?.__session === 'string' ? req.cookies.__session : ''
  const token = bearerToken || cookieToken
  if (!token) return null

  let userId = ''
  try {
    const payload = await verifyClerkToken(token)
    if (typeof payload.sub !== 'string' || !/^user_[A-Za-z0-9]+$/.test(payload.sub)) return null
    userId = payload.sub
  } catch {
    return null
  }

  if (await isAccountRevoked(userId)) return null

  if (
    adminUserIds.includes(userId) ||
    adminUserIdSuffixes.some((suffix) => userId.endsWith(suffix))
  ) {
    return { userId, email: '', isPremium: true }
  }

  if (!clerk) return { userId, email: '', isPremium: await billingHasPremium(userId) }

  try {
    const user = await clerk.users.getUser(userId)
    const primaryEmail = user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
    const email = primaryEmail?.verification?.status === 'verified' ? primaryEmail.emailAddress : ''
    return {
      userId,
      email: (email || '').toLowerCase(),
      isPremium: premiumFromMetadata(user.publicMetadata, user.privateMetadata) || await billingHasPremium(userId),
      liteUntil: activeLiteUntil(user.privateMetadata.capacitanceLiteUntil),
      accessRole: user.publicMetadata.accessRole === 'admin' ? 'admin' : 'user',
    }
  } catch (error) {
    console.warn('Clerk metadata unavailable for verified session', { status: error && typeof error === 'object' && 'status' in error ? error.status : 'unknown' })
    // A verified session must remain usable if Clerk's user API is temporarily unavailable.
    return { userId, email: '', isPremium: await billingHasPremium(userId) }
  }
}

export function isAdmin(user: ClerkUser | null): boolean {
  if (!user || user.previewMode) return false
  return isOwner(user) || user.accessRole === 'admin' || adminUserIds.includes(user.userId) ||
    adminUserIdSuffixes.some((suffix) => user.userId.endsWith(suffix)) || (
    Boolean(user.email) && adminEmails.includes(user.email.toLowerCase())
  )
}

export function hasPremiumAccess(user: ClerkUser | null): boolean {
  return isAdmin(user) || Boolean(user?.isPremium)
}

export function hasLiteAccess(user: ClerkUser | null): boolean {
  return hasPremiumAccess(user) || Boolean(activeLiteUntil(user?.liteUntil))
}

// Preview is a restriction of verified rights, never a source of PRO/admin rights.
export function restrictAccessForPreview(user: ClerkUser | null, mode: unknown): ClerkUser | null {
  if (!user || (mode !== 'basic' && mode !== 'lite')) return user
  const liteUntil = mode === 'lite'
    ? hasPremiumAccess(user) ? new Date(Date.now() + 60000).toISOString() : activeLiteUntil(user.liteUntil)
    : null
  return { ...user, isPremium: false, accessRole: 'user', previewMode: mode, liteUntil }
}

export async function getClerkUser(req: VercelRequest): Promise<ClerkUser | null> {
  const started = Date.now()
  const user = restrictAccessForPreview(await resolveClerkUser(req), req.headers['x-physez-preview'])
  metric('access_check.duration_ms', Date.now() - started)
  metric('access_check.outcome', 1, { outcome: !user ? 'anonymous' : hasPremiumAccess(user) ? 'pro' : hasLiteAccess(user) ? 'lite' : 'basic' })
  return user
}


export async function requireAdmin(req: VercelRequest) {
  const user = await getClerkUser(req)
  if (!user) return { user: null, error: { status: 401, message: 'Not authenticated' } as const }
  if (!isAdmin(user)) return { user, error: { status: 403, message: 'Admin only' } as const }
  return { user, error: null }
}

// Resolve the target independently of the caller before destructive student cleanup.
export async function deleteStudentLogin(userId: string, beforeDelete: () => Promise<unknown>, alreadyRevoked = false) {
  if (isAdmin({ userId, email: '', isPremium: false })) throw Error('Защищённый аккаунт нельзя удалить из списка студентов.')
  if (!clerk) throw Error('Удаление аккаунта недоступно: Clerk не настроен.')
  if (CLERK_PUBLISHABLE_KEY?.startsWith('pk_live_') !== CLERK_SECRET_KEY?.startsWith('sk_live_') && CLERK_PUBLISHABLE_KEY) throw Error('Ключи Clerk относятся к разным окружениям.')
  let target
  try { target = await clerk.users.getUser(userId) }
  catch (e) { if (alreadyRevoked && e && typeof e === 'object' && 'status' in e && e.status === 404) { await beforeDelete(); return }; throw e }
  const emails = target.emailAddresses.map(e => e.emailAddress.toLowerCase())
  if (emails.some(email => isAdmin({ userId, email, isPremium: false })) || target.publicMetadata.accessRole === 'admin' || target.publicMetadata.role === 'admin' || target.publicMetadata.role === 'teacher') throw Error('Защищённый аккаунт нельзя удалить из списка студентов.')
  await beforeDelete()
  await clerk.users.deleteUser(userId)
}

/** Read-only role check before linking student identities; never delete or alter logins. */
export async function assertStudentMergeAccount(userId:string){
  if(isAdmin({userId,email:'',isPremium:false}))throw Error('PROTECTED')
  if(!clerk)throw Error('Cannot verify account role')
  const target=await clerk.users.getUser(userId)
  if(target.publicMetadata.accessRole==='admin'||target.publicMetadata.role==='admin'||target.publicMetadata.role==='teacher'||target.emailAddresses.some(e=>isAdmin({userId,email:e.emailAddress,isPremium:false})))throw Error('PROTECTED')
}
