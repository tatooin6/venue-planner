// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { LayoutDefinition } from '../../layout-editor/types/layout'
const mocks = vi.hoisted(() => ({
  venues: vi.fn(),
  templates: vi.fn(),
  createEvent: vi.fn(),
  overview: vi.fn(),
  reserve: vi.fn(),
  geometry: vi.fn(),
}))
vi.mock('../../venues/repositories/SupabaseVenueRepository', () => ({
  venueRepository: { findAll: mocks.venues },
}))
vi.mock('../../layout-editor/repositories/SupabaseLayoutTemplateRepository', () => ({
  layoutTemplateRepository: { findByVenue: mocks.templates },
}))
vi.mock('../repositories/SupabaseEventRepository', () => ({
  eventRepository: {
    create: mocks.createEvent,
    findById: mocks.overview,
    saveGeometry: mocks.geometry,
  },
}))
vi.mock('../../reservations/repositories/SupabaseReservationRepository', () => ({
  reservationRepository: { create: mocks.reserve },
}))
vi.mock('../../layout-editor/components/LayoutCanvas', () => ({
  LayoutSurface: ({
    definition,
    onTransform,
  }: {
    definition: LayoutDefinition
    onTransform?: (id: string, patch: { x: number }) => void
  }) => (
    <section data-testid="surface" data-readonly={!onTransform}>
      <p>{definition.objects[0]?.x}</p>
      {onTransform && <button onClick={() => onTransform('t', { x: 310 })}>Move geometry</button>}
    </section>
  ),
}))
import { EventWizard } from '../components/EventWizard'
import { EventDetailPage } from '../../../pages/EventDetailPage'
import { EventGeometryPage } from '../../../pages/EventGeometryPage'
import { ReservationForm } from '../../reservations/components/ReservationForm'
const snapshot: LayoutDefinition = {
  version: 1,
  width: 900,
  height: 560,
  objects: [
    {
      id: 't',
      type: 'table',
      number: 1,
      shape: 'rectangle',
      width: 120,
      height: 70,
      x: 300,
      y: 250,
      rotation: 0,
    },
    { id: 'c', type: 'chair', tableId: 't', x: 400, y: 250, rotation: 0 },
  ],
}
const data = {
  event: {
    id: 'e',
    venueId: 'v',
    layoutTemplateId: 'template',
    name: 'Show',
    date: '2027-01-01',
    layoutSnapshot: snapshot,
    revision: 1,
    createdAt: 'now',
    updatedAt: 'now',
  },
  venueName: 'Club',
  tables: [{ id: 'table', eventId: 'e', sourceTableId: 't', number: 1, capacity: 1, reserved: 0 }],
  reservations: [],
}
let host: HTMLDivElement, root: Root, router: ReturnType<typeof createMemoryRouter>
beforeEach(() => {
  vi.resetAllMocks()
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  mocks.venues.mockResolvedValue([
    { id: 'v', name: 'Club' },
    { id: 'other', name: 'Other' },
  ])
  mocks.templates.mockImplementation((id: string) =>
    Promise.resolve(id === 'v' ? [{ id: 'template', venueId: 'v', name: 'Main' }] : []),
  )
  mocks.createEvent.mockResolvedValue({ id: 'e' })
  mocks.overview.mockResolvedValue(structuredClone(data))
  mocks.reserve.mockResolvedValue('r')
  mocks.geometry.mockResolvedValue({
    ...data.event,
    revision: 2,
    layoutSnapshot: {
      ...snapshot,
      objects: snapshot.objects.map((o) => (o.id === 't' ? { ...o, x: 310 } : o)),
    },
  })
})
afterEach(async () => {
  await act(async () => root.unmount())
  router?.dispose()
  host.remove()
})
async function render(path: string) {
  router = createMemoryRouter(
    [
      { path: '/events/new', element: <EventWizard /> },
      { path: '/events/:eventId', element: <EventDetailPage /> },
      { path: '/events/:eventId/layout', element: <EventDetailPage /> },
      { path: '/events/:eventId/layout/edit', element: <EventGeometryPage /> },
    ],
    { initialEntries: [path] },
  )
  await act(async () => root.render(<RouterProvider router={router} />))
}
async function click(text: string) {
  const button = Array.from(host.querySelectorAll('button,a')).find((e) => e.textContent === text)
  expect(button, `missing ${text}`).toBeTruthy()
  await act(async () => {
    ;(button as HTMLElement).click()
  })
}
async function fill(selector: string, value: string) {
  const element = host.querySelector(selector) as HTMLInputElement | HTMLSelectElement
  expect(element).toBeTruthy()
  await act(async () => {
    const prototype =
      element.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(element, value)
    element.dispatchEvent(
      new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }),
    )
  })
}
it('runs the event wizard, filters templates and confirms creation before navigating', async () => {
  await render('/events/new')
  expect(host.textContent).toContain('Step 1')
  await fill('input', 'Show')
  await click('Next')
  await fill('input[type=date]', '2027-01-01')
  await click('Next')
  await fill('select', 'v')
  await click('Next')
  expect(mocks.templates).toHaveBeenCalledWith('v')
  await fill('select', 'template')
  await click('Next')
  expect(host.textContent).toContain('Confirm event')
  expect(mocks.createEvent).not.toHaveBeenCalled()
  await click('Create Event')
  expect(mocks.createEvent).toHaveBeenCalledWith(
    expect.objectContaining({
      name: 'Show',
      date: '2027-01-01',
      venueId: 'v',
      layoutTemplateId: 'template',
    }),
  )
  expect(router.state.location.pathname).toBe('/events/e')
  expect(host.textContent).toContain('Event created.')
})
it('shows empty templates when changing venue and does not permit Next', async () => {
  await render('/events/new')
  await fill('input', 'Show')
  await click('Next')
  await fill('input[type=date]', '2027-01-01')
  await click('Next')
  await fill('select', 'other')
  await click('Next')
  expect(host.textContent).toContain('No templates')
  expect(
    (
      Array.from(host.querySelectorAll('button')).find(
        (b) => b.textContent === 'Next',
      ) as HTMLButtonElement
    ).disabled,
  ).toBe(true)
})
it('preserves wizard input and the request ID after a failed response', async () => {
  mocks.createEvent.mockRejectedValue(new Error('Network unavailable'))
  await render('/events/new')
  await fill('input', 'Show')
  await click('Next')
  await fill('input[type=date]', '2027-01-01')
  await click('Next')
  await fill('select', 'v')
  await click('Next')
  await fill('select', 'template')
  await click('Next')
  await click('Create Event')
  expect(host.textContent).toContain('Network unavailable')
  const id = mocks.createEvent.mock.calls[0][0].requestId
  await click('Create Event')
  expect(mocks.createEvent.mock.calls[1][0].requestId).toBe(id)
})
it('shows a missing event and handles loading errors', async () => {
  mocks.overview.mockResolvedValue(null)
  await render('/events/e')
  expect(host.textContent).toContain('not accessible')
  mocks.overview.mockRejectedValue(new Error('Read failed'))
  await act(async () => {
    await router.navigate('/events/other')
  })
  expect(host.textContent).toContain('Read failed')
})
it('shows overview totals and reservations from persisted data', async () => {
  mocks.overview.mockResolvedValue({
    ...data,
    tables: [{ ...data.tables[0], reserved: 1 }],
    reservations: [
      { id: 'r', contact: 'Tato', eventTableId: 'table', guests: [{ id: 'g', name: 'Daniela' }] },
    ],
  })
  await render('/events/e')
  expect(host.textContent).toContain('Capacity: 1 · Reserved: 1 · Available: 0')
  expect(host.textContent).toContain('Guests: Daniela')
  expect(host.textContent).toContain('Tato · Table 1')
})
it('requires review before reserving and refreshes overview after confirmation', async () => {
  await render('/events/e')
  await click('+ New Reservation')
  await fill('input', 'Tato')
  const inputs = host.querySelectorAll('input')
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(
      inputs[1],
      'Daniela',
    )
    inputs[1].dispatchEvent(new Event('input', { bubbles: true }))
  })
  await click('Table 1 · 1 free')
  await click('Review Reservation')
  expect(host.textContent).toContain('Confirm reservation')
  expect(mocks.reserve).not.toHaveBeenCalled()
  await click('Confirm Reservation')
  expect(mocks.reserve).toHaveBeenCalledWith(
    expect.objectContaining({ contact: 'Tato', guests: ['Daniela'], eventTableId: 'table' }),
  )
  expect(host.textContent).toContain('Reservation created.')
  expect(mocks.overview.mock.calls.length).toBeGreaterThan(1)
})
it('keeps insufficient tables focusable with an explanation and prevents selection', async () => {
  await act(async () =>
    root.render(
      <ReservationForm
        eventId="e"
        tables={[{ ...data.tables[0], reserved: 1 }]}
        onSaved={vi.fn()}
        onRefresh={vi.fn()}
        onCancel={vi.fn()}
      />,
    ),
  )
  const button = host.querySelector('[aria-disabled="true"]') as HTMLButtonElement
  expect(button.disabled).toBe(false)
  expect(button.getAttribute('aria-describedby')).toBeTruthy()
  expect(host.textContent).toContain('Not enough seats')
  await act(async () => button.click())
  expect(button.getAttribute('aria-pressed')).toBe('false')
})
it('retains guests after capacity errors and refreshes availability', async () => {
  mocks.reserve.mockRejectedValue(new Error('Not enough seats available.'))
  await render('/events/e')
  await click('+ New Reservation')
  await fill('input', 'Contact')
  await fill('div.flex label input', 'Guest')
  await click('Table 1 · 1 free')
  await click('Review Reservation')
  await click('Confirm Reservation')
  expect(host.textContent).toContain('Not enough seats available.')
  expect(host.textContent).toContain('Guest')
  expect(mocks.overview.mock.calls.length).toBeGreaterThan(1)
})
it('exposes read-only occupancy and explicit geometry entry', async () => {
  await render('/events/e/layout')
  expect(host.querySelector('[data-readonly=true]')).toBeTruthy()
  expect(host.textContent).toContain('read-only')
  expect(host.querySelector('a[href="/events/e/layout/edit"]')).toBeTruthy()
  expect(host.textContent).not.toContain('Move geometry')
})
it('edits and persists only event geometry and guards unsaved navigation', async () => {
  await render('/events/e/layout/edit')
  expect(host.textContent).toContain('Geometry only')
  await click('Move geometry')
  expect(host.textContent).toContain('Unsaved changes')
  await click('Back to occupancy')
  expect(host.textContent).toContain('Discard unsaved geometry?')
  await click('Keep editing')
  await click('Save event geometry')
  expect(mocks.geometry).toHaveBeenCalledWith(
    'e',
    1,
    expect.objectContaining({
      objects: expect.arrayContaining([expect.objectContaining({ id: 't', x: 310 })]),
    }),
  )
  expect(host.textContent).toContain('source template is unchanged')
  await click('Back to occupancy')
  expect(router.state.location.pathname).toBe('/events/e/layout')
})
it('adds/removes guests and recalculates insufficient-table selection', async () => {
  await render('/events/e')
  await click('+ New Reservation')
  await click('+ Add guest')
  expect(host.querySelectorAll('input')).toHaveLength(3)
  expect(host.querySelector('[aria-disabled=true]')).toBeTruthy()
  await click('Remove')
  expect(host.querySelectorAll('input')).toHaveLength(2)
  expect(host.querySelector('[aria-disabled=false]')).toBeTruthy()
})
it('prevents duplicate submissions while reservation persistence is pending', async () => {
  let resolve!: (value: string) => void
  mocks.reserve.mockImplementation(
    () =>
      new Promise<string>((r) => {
        resolve = r
      }),
  )
  await render('/events/e')
  await click('+ New Reservation')
  await fill('input', 'Contact')
  await fill('div.flex label input', 'Guest')
  await click('Table 1 · 1 free')
  await click('Review Reservation')
  await act(async () => {
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    host
      .querySelector('form')!
      .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  })
  expect(mocks.reserve).toHaveBeenCalledTimes(1)
  expect(host.textContent).toContain('Saving...')
  await act(async () => resolve('r'))
})
