import { supabase } from '../../../lib/supabase/client'
import { assertSavable, isLayoutDefinition } from '../services/layoutDefinition'
import type {
  LayoutTemplate,
  CreateLayoutTemplateInput,
  SaveLayoutTemplateInput,
} from '../types/layout'
import type { LayoutTemplateRepository } from './LayoutTemplateRepository'

interface LayoutRow {
  id: string
  venue_id: string
  name: string
  definition: unknown
  created_at: string
  updated_at: string
}

function mapRow(row: LayoutRow): LayoutTemplate {
  if (!isLayoutDefinition(row.definition)) {
    throw new Error(`Layout ${row.id} has an invalid stored definition.`)
  }

  return {
    id: row.id,
    venueId: row.venue_id,
    name: row.name,
    definition: row.definition,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export class SupabaseLayoutTemplateRepository implements LayoutTemplateRepository {
  async create(input: CreateLayoutTemplateInput): Promise<LayoutTemplate> {
    assertSavable(input.definition)
    if (!input.name.trim()) throw new Error('Template name is required.')
    const { data, error } = await supabase
      .from('layout_templates')
      .insert({ venue_id: input.venueId, name: input.name.trim(), definition: input.definition })
      .select('id, venue_id, name, definition, created_at, updated_at')
      .single()
    if (error) throw new Error(`Unable to create template: ${error.message}`)
    return mapRow(data)
  }

  async save(input: SaveLayoutTemplateInput): Promise<LayoutTemplate> {
    assertSavable(input.definition)
    if (!input.name.trim()) throw new Error('Template name is required.')
    const { data, error } = await supabase
      .from('layout_templates')
      .update({ name: input.name.trim(), definition: input.definition })
      .eq('id', input.id)
      .eq('venue_id', input.venueId)
      .select('id, venue_id, name, definition, created_at, updated_at')
      .single()
    if (error) throw new Error(`Unable to save template: ${error.message}`)
    return mapRow(data)
  }

  async findById(id: string): Promise<LayoutTemplate | null> {
    const { data, error } = await supabase
      .from('layout_templates')
      .select('id, venue_id, name, definition, created_at, updated_at')
      .eq('id', id)
      .maybeSingle()

    if (error) throw new Error(`Unable to load layout: ${error.message}`)
    return data ? mapRow(data) : null
  }

  async findByVenue(venueId: string): Promise<LayoutTemplate[]> {
    const { data, error } = await supabase
      .from('layout_templates')
      .select('id, venue_id, name, definition, created_at, updated_at')
      .eq('venue_id', venueId)
      .order('updated_at', { ascending: false })

    if (error) throw new Error(`Unable to load layouts: ${error.message}`)
    return data.map(mapRow)
  }

  async delete(id: string): Promise<void> {
    const { error } = await supabase.from('layout_templates').delete().eq('id', id)
    if (error?.code === '23503')
      throw new Error(
        'Cannot delete this record because templates or historical events depend on it.',
      )
    if (error) throw new Error(`Unable to delete layout: ${error.message}`)
  }
}

export const layoutTemplateRepository: LayoutTemplateRepository =
  new SupabaseLayoutTemplateRepository()
