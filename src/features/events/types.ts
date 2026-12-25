import type { LayoutDefinition } from '../layout-editor/types/layout'
export interface Event {
  id: string
  venueId: string
  layoutTemplateId: string
  layoutSnapshot: LayoutDefinition
  name: string
  date: string
  revision: number
  createdAt: string
  updatedAt: string
}
export interface EventTable {
  id: string
  eventId: string
  sourceTableId: string
  number: number
  capacity: number
  reserved: number
}
export interface CreateEventInput {
  requestId: string
  name: string
  date: string
  venueId: string
  layoutTemplateId: string
}
