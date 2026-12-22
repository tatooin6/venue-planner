import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
vi.mock('../features/venues/repositories/SupabaseVenueRepository', () => ({ venueRepository: { findAll: vi.fn() } }))
import { VenuesPage } from './VenuesPage'

it('renders the authenticated page shell and loading state before fetching', () => {
  const html = renderToStaticMarkup(<MemoryRouter><VenuesPage /></MemoryRouter>)
  expect(html).toContain('>Venues</h1>')
  expect(html).toContain('+ New Venue')
  expect(html).toContain('Loading venues...')
  expect(html).toContain('href="/app"')
})
