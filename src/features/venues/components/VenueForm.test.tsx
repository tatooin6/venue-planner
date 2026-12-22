import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { VenueForm } from './VenueForm'

it('renders labeled creation fields, required name and a non-submit Cancel action', () => {
  const html = renderToStaticMarkup(<VenueForm onSave={vi.fn()} onCancel={vi.fn()} />)
  expect(html).toContain('New Venue')
  expect(html).toContain('for="venue-name"')
  expect(html).toContain('required=""')
  expect(html).toContain('Description (optional)')
  expect(html).toContain('type="button"')
  expect(html).toContain('Cancel')
})

it('populates editing fields and escapes persisted content', () => {
  const html = renderToStaticMarkup(<VenueForm venue={{ id: 'a', name: '<Club>', description: 'Notes', createdAt: '', updatedAt: '' }} onSave={vi.fn()} onCancel={vi.fn()} />)
  expect(html).toContain('Edit Venue')
  expect(html).toContain('value="&lt;Club&gt;"')
  expect(html).toContain('>Notes</textarea>')
})

it('renders nullable descriptions as an empty textarea', () => {
  const html = renderToStaticMarkup(<VenueForm venue={{ id: 'a', name: 'Club', description: null, createdAt: '', updatedAt: '' }} onSave={vi.fn()} onCancel={vi.fn()} />)
  expect(html).toContain('></textarea>')
})
