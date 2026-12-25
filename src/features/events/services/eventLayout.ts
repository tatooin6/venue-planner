import type { LayoutDefinition } from '../../layout-editor/types/layout'
import { assertSavable } from '../../layout-editor/services/layoutDefinition'
import { capacity } from '../../layout-editor/services/layoutOperations'
import type { EventTable } from '../types'
export function snapshotTables(definition: LayoutDefinition) {
  assertSavable(definition)
  return definition.objects
    .filter((o) => o.type === 'table')
    .map((t) => ({ sourceTableId: t.id, number: t.number, capacity: capacity(definition, t.id) }))
}
export function availability(t: Pick<EventTable, 'capacity' | 'reserved'>): number {
  return Math.max(0, t.capacity - t.reserved)
}
export function totals(tables: EventTable[]) {
  return tables.reduce(
    (sum, t) => ({
      capacity: sum.capacity + t.capacity,
      reserved: sum.reserved + t.reserved,
      available: sum.available + availability(t),
    }),
    { capacity: 0, reserved: 0, available: 0 },
  )
}
export function occupancyLabel(t: EventTable): string {
  return t.reserved === 0 ? 'Empty' : availability(t) === 0 ? 'Full' : 'Partial'
}
export function validEventDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
