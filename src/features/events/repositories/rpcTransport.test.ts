import { beforeEach, expect, it, vi } from 'vitest'
const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }))
vi.mock('../../../lib/supabase/client', async () => {
  const { createClient } = await import('@supabase/supabase-js')
  return {
    supabase: createClient('https://supabase.invalid', 'test-publishable-key', {
      global: { fetch: fetchMock },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    }),
  }
})
import { SupabaseEventRepository } from './SupabaseEventRepository'
import { SupabaseReservationRepository } from '../../reservations/repositories/SupabaseReservationRepository'
const row = {
  id: 'e',
  venue_id: 'v',
  layout_template_id: 't',
  name: 'Show',
  date: '2027-01-01',
  revision: 1,
  created_at: 'now',
  updated_at: 'now',
  layout_snapshot: { version: 1 as const, width: 900, height: 560, objects: [] },
}
beforeEach(() => {
  fetchMock.mockReset()
})
it('requests singular composite RPC responses through the real Supabase client (mock HTTP, no remote calls)', async () => {
  fetchMock.mockImplementation(async (input: RequestInfo | URL, options?: RequestInit) => {
    expect(
      (input instanceof Request ? input.headers : new Headers(options?.headers)).get('Accept'),
    ).toBe('application/vnd.pgrst.object+json')
    return new Response(JSON.stringify(row), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  })
  const events = new SupabaseEventRepository()
  expect(
    (
      await events.create({
        requestId: 'e',
        venueId: 'v',
        layoutTemplateId: 't',
        name: 'Show',
        date: '2027-01-01',
      })
    ).id,
  ).toBe('e')
  expect((await events.saveGeometry('e', 1, row.layout_snapshot)).id).toBe('e')
  fetchMock.mockImplementation(async (input: RequestInfo | URL, options?: RequestInit) => {
    expect(
      (input instanceof Request ? input.headers : new Headers(options?.headers)).get('Accept'),
    ).toBe('application/vnd.pgrst.object+json')
    return new Response(JSON.stringify({ id: 'r' }), { status: 200 })
  })
  expect(
    await new SupabaseReservationRepository().create({
      requestId: 'r',
      eventId: 'e',
      eventTableId: 'table',
      contact: 'Tato',
      guests: ['Guest'],
    }),
  ).toBe('r')
  expect(fetchMock).toHaveBeenCalledTimes(3)
})
it('handles scalar JSON overview null and server capacity errors over the mocked HTTP boundary', async () => {
  fetchMock.mockResolvedValueOnce(
    new Response('null', { status: 200, headers: { 'Content-Type': 'application/json' } }),
  )
  expect(await new SupabaseEventRepository().findById('missing')).toBeNull()
  fetchMock.mockResolvedValueOnce(
    new Response(JSON.stringify({ code: 'P0001', message: 'Not enough seats available.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  await expect(
    new SupabaseReservationRepository().create({
      requestId: 'r',
      eventId: 'e',
      eventTableId: 'table',
      contact: 'Tato',
      guests: ['Guest'],
    }),
  ).rejects.toThrow('Not enough seats')
})
