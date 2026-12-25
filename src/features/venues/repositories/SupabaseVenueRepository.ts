import { supabase } from '../../../lib/supabase/client'
import type { Venue, CreateVenueInput, UpdateVenueInput } from '../types/venue'
import type { VenueRepository } from './VenueRepository'

interface VenueRow {
  id: string
  name: string
  description: string | null
  created_at: string
  updated_at: string
}

const columns = 'id, name, description, created_at, updated_at'
function mapRow(row: VenueRow): Venue {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export function normalizeVenueInput(input: UpdateVenueInput): UpdateVenueInput {
  const result: UpdateVenueInput = {}
  if (input.name !== undefined) {
    result.name = input.name.trim()
    if (!result.name) throw new Error('Name is required.')
  }
  if (input.description !== undefined) result.description = input.description?.trim() || null
  return result
}

export class SupabaseVenueRepository implements VenueRepository {
  async findAll(): Promise<Venue[]> {
    const { data, error } = await supabase
      .from('venues')
      .select(columns)
      .order('updated_at', { ascending: false })
    if (error) throw new Error(`Unable to load venues: ${error.message}`)
    return data.map(mapRow)
  }

  async findById(id: string): Promise<Venue | null> {
    const { data, error } = await supabase.from('venues').select(columns).eq('id', id).maybeSingle()
    if (error) throw new Error(`Unable to load venue: ${error.message}`)
    return data ? mapRow(data) : null
  }

  async create(input: CreateVenueInput): Promise<Venue> {
    // Ownership is assigned by auth.uid() in PostgreSQL, never by form input.
    const payload = normalizeVenueInput({
      name: input.name,
      description: input.description ?? null,
    })
    const { data, error } = await supabase.from('venues').insert(payload).select(columns).single()
    if (error) throw new Error(`Unable to create venue: ${error.message}`)
    return mapRow(data)
  }

  async update(id: string, input: UpdateVenueInput): Promise<Venue> {
    const { data, error } = await supabase
      .from('venues')
      .update(normalizeVenueInput(input))
      .eq('id', id)
      .select(columns)
      .single()
    if (error) throw new Error(`Unable to update venue: ${error.message}`)
    return mapRow(data)
  }

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('venues').delete().eq('id', id)
    if (error?.code === '23503')
      throw new Error(
        'Cannot delete this record because templates or historical events depend on it.',
      )
    if (error) throw new Error(`Unable to delete venue: ${error.message}`)
  }
}

export const venueRepository: VenueRepository = new SupabaseVenueRepository()
