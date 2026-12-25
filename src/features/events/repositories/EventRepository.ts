import type { LayoutDefinition } from '../../layout-editor/types/layout'
import type { Reservation } from '../../reservations/types'
import type { CreateEventInput, Event, EventTable } from '../types'
export interface EventOverview {
  event: Event
  venueName: string
  tables: EventTable[]
  reservations: Reservation[]
}
export interface EventRepository {
  findAll(): Promise<Event[]>
  findById(id: string): Promise<EventOverview | null>
  create(input: CreateEventInput): Promise<Event>
  saveGeometry(id: string, revision: number, snapshot: LayoutDefinition): Promise<Event>
}
