import assert from 'node:assert/strict'
import { restrictAccessForPreview, hasPremiumAccess, hasLiteAccess, isAdmin, isOwner, type ClerkUser } from '../api/_lib/auth'
import { clementAccess } from '../api/_lib/clementLab'
const ownerId = 'user_accessTestOwner'
const previous = process.env.OWNER_USER_IDS
process.env.OWNER_USER_IDS = ownerId
try {
  const future = new Date(Date.now() + 3600000).toISOString()
  const users: ClerkUser[] = [
    { userId: 'user_basic', email: '', isPremium: false },
    { userId: 'user_lite', email: '', isPremium: false, liteUntil: future },
    { userId: 'user_expired', email: '', isPremium: false, liteUntil: '2000-01-01' },
    { userId: 'user_pro', email: '', isPremium: true },
    { userId: 'user_admin', email: '', isPremium: false, accessRole: 'admin' },
    { userId: ownerId, email: '', isPremium: false },
  ]
  for (const user of users) {
    for (const mode of ['basic', 'lite'] as const) {
      const restricted = restrictAccessForPreview(user, mode)!
      assert.equal(hasPremiumAccess(restricted), false, `${user.userId}/${mode}: no PRO`)
      assert.equal(isAdmin(restricted), false, `${user.userId}/${mode}: no admin`)
      assert.equal(isOwner(restricted), false, `${user.userId}/${mode}: no owner`)
      assert.deepEqual(clementAccess(restricted), { canMonitor: false, canUsePro: false })
      assert.equal(hasLiteAccess(restricted), mode === 'lite' && hasLiteAccess(user))
      assert.equal(restricted.userId, user.userId, 'Keep data ownership')
    }
    assert.equal(restrictAccessForPreview(user, 'pro'), user, 'Cannot request PRO through header')
    assert.equal(restrictAccessForPreview(user, ['lite']), user, 'Header arrays never grant rights')
  }
  assert.equal(restrictAccessForPreview(null, 'lite'), null)
  assert.equal(isOwner(users[5]), true, 'Owner retains full access outside preview')
  assert.equal(hasPremiumAccess(users[0]), false)
  assert.equal(hasPremiumAccess(users[1]), false)
  assert.equal(hasPremiumAccess(users[2]), false)
  assert.equal(hasPremiumAccess(users[3]), true)
  console.log('PASS: Basic/Lite/expired/PRO/admin/owner, preview cannot elevate access, owner preview cannot bypass guards, ownership unchanged.')
} finally {
  if (previous === undefined) delete process.env.OWNER_USER_IDS
  else process.env.OWNER_USER_IDS = previous
}
