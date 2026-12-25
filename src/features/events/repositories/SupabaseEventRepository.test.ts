import { beforeEach, expect, it, vi } from 'vitest'
const { query, rpc, from } = vi.hoisted(() => {
  const query = { select: vi.fn(), order: vi.fn(), single: vi.fn() }
  return { query, from: vi.fn(() => query), rpc: vi.fn() }
})
vi.mock('../../../lib/supabase/client', () => ({ supabase: { from, rpc } }))
import { SupabaseEventRepository } from './SupabaseEventRepository'
import { SupabaseReservationRepository } from '../../reservations/repositories/SupabaseReservationRepository'
const repository = new SupabaseEventRepository(),
  reservations = new SupabaseReservationRepository()
const snapshot = { version: 1 as const, width: 900, height: 560, objects: [] }
const row = {
  id: 'e',
  venue_id: 'v',
  layout_template_id: 't',
  layout_snapshot: snapshot,
  name: 'Show',
  date: '2027-01-01',
  revision: 1,
  created_at: 'now',
  updated_at: 'now',
}
beforeEach(() => {
  vi.resetAllMocks()
  from.mockReturnValue(query)
  query.select.mockReturnValue(query)
})
it('loads and maps event records', async () => {
  query.order.mockResolvedValue({ data: [row], error: null })
  const result = await repository.findAll()
  expect(from).toHaveBeenCalledWith('events')
  expect(result[0]).toMatchObject({ venueId: 'v', layoutSnapshot: snapshot, layoutTemplateId: 't' })
})
it('loads a consistent overview and missing records', async () => {
  rpc.mockResolvedValueOnce({ data: null, error: null })
  expect(await repository.findById('missing')).toBeNull()
  rpc.mockResolvedValueOnce({
    data: {
      event: row,
      venue_name: 'Club',
      tables: [
        { id: 'table', event_id: 'e', source_table_id: 't1', number: 1, capacity: 2, reserved: 1 },
      ],
      reservations: [
        {
          id: 'r',
          event_id: 'e',
          event_table_id: 'table',
          contact: 'Tato',
          created_at: 'now',
          guests: [{ id: 'g', name: 'Tato' }],
        },
      ],
    },
    error: null,
  })
  expect(await repository.findById('e')).toMatchObject({
    venueName: 'Club',
    tables: [{ sourceTableId: 't1', reserved: 1 }],
    reservations: [{ guests: [{ name: 'Tato' }] }],
  })
})
it('creates through RPC without accepting a client snapshot or owner', async () => {
  rpc.mockReturnValue(query)
  query.single.mockResolvedValue({ data: row, error: null })
  await repository.create({
    requestId: 'e',
    venueId: 'v',
    layoutTemplateId: 't',
    name: ' Show ',
    date: '2027-01-01',
  })
  expect(rpc).toHaveBeenCalledWith('create_event', {
    p_id: 'e',
    p_venue_id: 'v',
    p_template_id: 't',
    p_name: 'Show',
    p_date: '2027-01-01',
  })
})
it('saves geometry with optimistic revision', async () => {
  rpc.mockReturnValue(query)
  query.single.mockResolvedValue({ data: row, error: null })
  await repository.saveGeometry('e', 1, snapshot)
  expect(query.single).toHaveBeenCalledTimes(1)
  expect(rpc).toHaveBeenCalledWith('save_event_geometry', {
    p_event_id: 'e',
    p_revision: 1,
    p_snapshot: snapshot,
  })
})
it('reserves with an idempotency key and normalized names', async () => {
  rpc.mockReturnValue(query)
  query.single.mockResolvedValue({ data: { id: 'r' }, error: null })
  expect(
    await reservations.create({
      requestId: 'r',
      eventId: 'e',
      eventTableId: 'table',
      contact: ' Tato ',
      guests: [' Daniela '],
    }),
  ).toBe('r')
  expect(rpc).toHaveBeenCalledWith('create_reservation', {
    p_id: 'r',
    p_event_id: 'e',
    p_table_id: 'table',
    p_contact: 'Tato',
    p_guests: ['Daniela'],
  })
})
it('propagates persistence failures for every operation', async () => {
  const error = { message: 'denied' }
  query.order.mockResolvedValue({ data: null, error })
  query.single.mockResolvedValue({ data: null, error })
  rpc.mockReturnValue(
    Object.assign(Promise.resolve({ data: null, error }), { single: query.single }),
  )
  for (const action of [
    () => repository.findAll(),
    () => repository.findById('e'),
    () =>
      repository.create({
        requestId: 'e',
        venueId: 'v',
        layoutTemplateId: 't',
        name: 'Show',
        date: '2027-01-01',
      }),
    () => repository.saveGeometry('e', 1, snapshot),
    () =>
      reservations.create({
        requestId: 'r',
        eventId: 'e',
        eventTableId: 't',
        contact: 'Name',
        guests: ['Guest'],
      }),
  ])
    await expect(action()).rejects.toThrow('denied')
})
