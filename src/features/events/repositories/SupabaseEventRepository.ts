import { supabase } from '../../../lib/supabase/client'
import { assertSavable } from '../../layout-editor/services/layoutDefinition'
import type { LayoutDefinition } from '../../layout-editor/types/layout'
import type { CreateEventInput, Event } from '../types'
import type { EventOverview, EventRepository } from './EventRepository'
interface EventRow {
  id: string
  venue_id: string
  layout_template_id: string
  layout_snapshot: LayoutDefinition
  name: string
  date: string
  revision: number
  created_at: string
  updated_at: string
}
interface OverviewRow {
  event: EventRow
  venue_name: string
  tables: {
    id: string
    event_id: string
    source_table_id: string
    number: number
    capacity: number
    reserved: number
  }[]
  reservations: {
    id: string
    event_id: string
    event_table_id: string
    contact: string
    created_at: string
    guests: { id: string; name: string }[]
  }[]
}
function mapEvent(row: EventRow): Event {
  assertSavable(row.layout_snapshot)
  return {
    id: row.id,
    venueId: row.venue_id,
    layoutTemplateId: row.layout_template_id,
    layoutSnapshot: row.layout_snapshot,
    name: row.name,
    date: row.date,
    revision: row.revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}
export class SupabaseEventRepository implements EventRepository {
  async findAll(): Promise<Event[]> {
    const { data, error } = await supabase
      .from('events')
      .select('*')
      .order('date', { ascending: true })
    if (error) throw new Error(`Unable to load events: ${error.message}`)
    return data.map(mapEvent)
  }
  async findById(id: string): Promise<EventOverview | null> {
    const { data, error } = await supabase.rpc('event_overview', { p_event_id: id })
    if (error) throw new Error(`Unable to load event: ${error.message}`)
    if (!data) return null
    const row = data as OverviewRow
    return {
      event: mapEvent(row.event),
      venueName: row.venue_name,
      tables: row.tables.map((t) => ({
        id: t.id,
        eventId: t.event_id,
        sourceTableId: t.source_table_id,
        number: Number(t.number),
        capacity: t.capacity,
        reserved: Number(t.reserved),
      })),
      reservations: row.reservations.map((r) => ({
        id: r.id,
        eventId: r.event_id,
        eventTableId: r.event_table_id,
        contact: r.contact,
        createdAt: r.created_at,
        guests: r.guests,
      })),
    }
  }
  async create(input: CreateEventInput): Promise<Event> {
    const { data, error } = await supabase
      .rpc('create_event', {
        p_id: input.requestId,
        p_name: input.name.trim(),
        p_date: input.date,
        p_venue_id: input.venueId,
        p_template_id: input.layoutTemplateId,
      })
      .single<EventRow>()
    if (error) throw new Error(`Unable to create event: ${error.message}`)
    return mapEvent(data)
  }
  async saveGeometry(id: string, revision: number, snapshot: LayoutDefinition): Promise<Event> {
    assertSavable(snapshot)
    const { data, error } = await supabase
      .rpc('save_event_geometry', {
        p_event_id: id,
        p_revision: revision,
        p_snapshot: snapshot,
      })
      .single<EventRow>()
    if (error) throw new Error(`Unable to save event layout: ${error.message}`)
    return mapEvent(data)
  }
}
export const eventRepository: EventRepository = new SupabaseEventRepository()
