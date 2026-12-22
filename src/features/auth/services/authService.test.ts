import { beforeEach, expect, it, vi } from 'vitest'
const auth = vi.hoisted(() => ({ signInWithPassword: vi.fn(), signOut: vi.fn() }))
vi.mock('../../../lib/supabase/client', () => ({ supabase: { auth } }))
import { signInWithPassword, signOut } from './authService'
beforeEach(() => vi.resetAllMocks())
it('forwards password authentication to the existing client', async () => {
  auth.signInWithPassword.mockResolvedValue({ error: null })
  await signInWithPassword('user@example.com', 'password')
  expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'user@example.com', password: 'password' })
})
it('propagates authentication errors', async () => {
  auth.signInWithPassword.mockResolvedValue({ error: { message: 'Invalid credentials' } })
  await expect(signInWithPassword('user@example.com', 'wrong')).rejects.toThrow('Invalid credentials')
})
it('signs out and propagates failures', async () => {
  auth.signOut.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { message: 'Unavailable' } })
  await signOut()
  await expect(signOut()).rejects.toThrow('Unavailable')
})
