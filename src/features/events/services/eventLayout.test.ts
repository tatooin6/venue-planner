import { describe, expect, it } from 'vitest'
import { availability, occupancyLabel, snapshotTables, totals, validEventDate } from './eventLayout'
import type { LayoutDefinition } from '../../layout-editor/types/layout'
import type { EventTable } from '../types'
const d: LayoutDefinition = {
  version: 1,
  width: 900,
  height: 560,
  objects: [
    {
      id: 't',
      type: 'table',
      number: 1,
      shape: 'circle',
      width: 100,
      height: 100,
      x: 200,
      y: 200,
      rotation: 0,
    },
    { id: 'c', type: 'chair', tableId: 't', x: 200, y: 300, rotation: 0 },
  ],
}
describe('event domain', () => {
  it('derives snapshot table capacity from associations, not metadata', () => {
    expect(snapshotTables(d)).toEqual([{ sourceTableId: 't', number: 1, capacity: 1 }])
    expect(snapshotTables({ ...d, objects: [d.objects[0]] })[0].capacity).toBe(0)
  })
  it('rejects invalid references and duplicate table numbers before use', () => {
    expect(() => snapshotTables({ ...d, objects: [d.objects[1]] })).toThrow('assigned table')
    expect(() =>
      snapshotTables({ ...d, objects: [...d.objects, { ...d.objects[0], id: 'other' }] }),
    ).toThrow('unique')
  })
  it('derives nonnegative availability and accessible occupancy labels', () => {
    const t: EventTable = {
      id: 'a',
      eventId: 'e',
      sourceTableId: 't',
      number: 1,
      capacity: 4,
      reserved: 0,
    }
    expect(occupancyLabel(t)).toBe('Empty')
    expect(occupancyLabel({ ...t, reserved: 2 })).toBe('Partial')
    expect(occupancyLabel({ ...t, reserved: 4 })).toBe('Full')
    expect(availability({ ...t, reserved: 5 })).toBe(0)
    expect(totals([t, { ...t, id: 'b', capacity: 6, reserved: 3 }])).toEqual({
      capacity: 10,
      reserved: 3,
      available: 7,
    })
  })
  it('validates calendar dates including leap years and supported years', () => {
    expect(validEventDate('2028-02-29')).toBe(true)
    for (const value of ['2027-02-29', '2027-02-30', '0000-01-01', '2027-13-01', 'not-a-date', ''])
      expect(validEventDate(value)).toBe(false)
    expect(validEventDate('0001-01-01')).toBe(true)
  })
})
