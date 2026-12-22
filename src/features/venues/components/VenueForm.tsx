import { useRef, useState, type FormEvent } from 'react'
import type { CreateVenueInput, Venue } from '../types/venue'

interface Props {
  venue?: Venue
  onSave: (input: CreateVenueInput) => Promise<void>
  onCancel: () => void
}

export function VenueForm({ venue, onSave, onCancel }: Props) {
  const [name, setName] = useState(venue?.name ?? '')
  const [description, setDescription] = useState(venue?.description ?? '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()
  const submitting = useRef(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    if (!name.trim()) { setError('Name is required.'); return }
    submitting.current = true
    setPending(true)
    setError(undefined)
    try {
      await onSave({ name: name.trim(), description: description.trim() || null })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to save venue.')
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return <section aria-labelledby="venue-form-title" className="rounded-lg border border-slate-200 bg-white p-4">
    <h2 id="venue-form-title" className="text-lg font-semibold">{venue ? 'Edit Venue' : 'New Venue'}</h2>
    <form onSubmit={(event) => void submit(event)} className="mt-4 space-y-4" aria-busy={pending}>
      <fieldset disabled={pending} className="space-y-4">
        <div><label htmlFor="venue-name" className="block">Name</label><input autoFocus id="venue-name" required value={name} onChange={(event) => setName(event.target.value)} className="w-full rounded border border-slate-300 p-2" /></div>
        <div><label htmlFor="venue-description" className="block">Description (optional)</label><textarea id="venue-description" value={description} onChange={(event) => setDescription(event.target.value)} className="w-full rounded border border-slate-300 p-2" /></div>
        <div className="flex gap-3"><button type="submit" className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50">{pending ? 'Saving...' : 'Save Venue'}</button><button type="button" onClick={onCancel} className="rounded border px-4 py-2">Cancel</button></div>
      </fieldset>
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </form>
  </section>
}
