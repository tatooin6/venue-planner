import { beforeEach, describe, expect, it, vi } from 'vitest'

const { query, from } = vi.hoisted(() => {
  const query = { select: vi.fn(), order: vi.fn(), eq: vi.fn(), maybeSingle: vi.fn(), single: vi.fn(), insert: vi.fn(), update: vi.fn(), delete: vi.fn() }
  return { query, from: vi.fn(() => query) }
})
vi.mock('../../../lib/supabase/client', () => ({ supabase: { from } }))
import { SupabaseVenueRepository, normalizeVenueInput } from './SupabaseVenueRepository'

const row = { id: 'a', name: 'Club', description: null, created_at: 'start', updated_at: 'end' }
const venue = { id: 'a', name: 'Club', description: null, createdAt: 'start', updatedAt: 'end' }
const repository = new SupabaseVenueRepository()
beforeEach(() => {
  vi.resetAllMocks()
  from.mockReturnValue(query)
  for (const method of Object.values(query)) method.mockReturnValue(query)
})
describe('Venue repository (mocked persistence, not RLS)', () => {
  it('lists and maps records in modification order', async () => {
    query.order.mockResolvedValue({ data: [row], error: null })
    expect(await repository.findAll()).toEqual([venue])
    expect(from).toHaveBeenCalledWith('venues')
    expect(query.order).toHaveBeenCalledWith('updated_at', { ascending: false })
  })
  it('finds a record by ID', async () => {
    query.maybeSingle.mockResolvedValue({ data: row, error: null })
    expect(await repository.findById('a')).toEqual(venue)
    expect(query.eq).toHaveBeenCalledWith('id', 'a')
  })
  it('returns null for an inaccessible or missing record', async () => {
    query.maybeSingle.mockResolvedValue({ data: null, error: null })
    expect(await repository.findById('missing')).toBeNull()
  })
  it('creates without accepting ownership or other arbitrary fields', async () => {
    query.single.mockResolvedValue({ data: row, error: null })
    const input = { name: ' Club ', description: ' ', user_id: 'other' }
    expect(await repository.create(input)).toEqual(venue)
    expect(query.insert).toHaveBeenCalledWith({ name: 'Club', description: null })
  })
  it('updates only supplied fields and selects the saved record', async () => {
    query.single.mockResolvedValue({ data: row, error: null })
    expect(await repository.update('a', { name: 'Club' })).toEqual(venue)
    expect(query.update).toHaveBeenCalledWith({ name: 'Club' })
    expect(query.eq).toHaveBeenCalledWith('id', 'a')
  })
  it('deletes by ID', async () => {
    query.eq.mockResolvedValue({ error: null })
    await repository.delete('a')
    expect(query.delete).toHaveBeenCalled()
    expect(query.eq).toHaveBeenCalledWith('id', 'a')
  })
  it.each(['list', 'find', 'create', 'update', 'delete'])('propagates %s errors', async (operation) => {
    const failure = { data: null, error: { message: 'denied' } }
    query.order.mockResolvedValue(failure)
    query.maybeSingle.mockResolvedValue(failure)
    query.single.mockResolvedValue(failure)
    const operations = {
      list: () => repository.findAll(), find: () => repository.findById('a'),
      create: () => repository.create({ name: 'Club' }), update: () => repository.update('a', { name: 'Club' }),
      delete: () => { query.eq.mockResolvedValue(failure); return repository.delete('a') },
    }
    await expect(operations[operation as keyof typeof operations]()).rejects.toThrow('denied')
  })
  it('rejects blank names and normalizes nullable descriptions', () => {
    expect(() => normalizeVenueInput({ name: ' \t\n' })).toThrow('Name is required.')
    expect(normalizeVenueInput({ description: ' ' })).toEqual({ description: null })
    expect(normalizeVenueInput({ description: ' Notes ' })).toEqual({ description: 'Notes' })
    expect(normalizeVenueInput({})).toEqual({})
  })
})
