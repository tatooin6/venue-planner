import { useCallback, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { venueRepository } from '../../venues/repositories/SupabaseVenueRepository'
import { layoutTemplateRepository } from '../../layout-editor/repositories/SupabaseLayoutTemplateRepository'
import { eventRepository } from '../repositories/SupabaseEventRepository'
import { validEventDate } from '../services/eventLayout'
import { useAsyncData } from '../services/useAsyncData'
export function EventWizard() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0),
    [name, setName] = useState(''),
    [date, setDate] = useState(''),
    [venueId, setVenueId] = useState(''),
    [templateId, setTemplateId] = useState(''),
    [pending, setPending] = useState(false),
    [error, setError] = useState<string>()
  const request = useRef(crypto.randomUUID()),
    busy = useRef(false)
  const venues = useAsyncData(useCallback(() => venueRepository.findAll(), []))
  const templates = useAsyncData(
    useCallback(
      () => (venueId ? layoutTemplateRepository.findByVenue(venueId) : Promise.resolve([])),
      [venueId],
    ),
  )
  const venue = venues.data?.find((v) => v.id === venueId),
    template = templates.data?.find((t) => t.id === templateId && t.venueId === venueId)
  const valid = [!!name.trim(), validEventDate(date), !!venue, !!template, true][step]
  function changed() {
    request.current = crypto.randomUUID()
    setError(undefined)
  }
  async function submit() {
    if (busy.current) return
    if (!name.trim() || !validEventDate(date) || !venue || !template) {
      setError('Complete all steps before creating the event.')
      return
    }
    busy.current = true
    setPending(true)
    setError(undefined)
    try {
      const event = await eventRepository.create({
        requestId: request.current,
        name,
        date,
        venueId,
        layoutTemplateId: templateId,
      })
      navigate(`/events/${event.id}`, { replace: true, state: { created: true } })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to create event.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  const steps = ['Name', 'Date', 'Venue', 'Layout Template', 'Create']
  return (
    <main className="mx-auto max-w-3xl space-y-4 p-6">
      <Link to="/events">Events</Link>
      <h1 className="text-2xl font-semibold">Create Event</h1>
      <p aria-live="polite">
        Step {step + 1} of 5: {steps[step]}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) {
            if (step === 4) void submit()
            else setStep((s) => s + 1)
          }
        }}
      >
        <fieldset disabled={pending} className="space-y-4">
          {step === 0 && (
            <label className="block">
              Name{' '}
              <input
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  changed()
                }}
                className="border p-2"
              />
            </label>
          )}
          {step === 1 && (
            <label className="block">
              Date{' '}
              <input
                required
                type="date"
                min="0001-01-01"
                max="9999-12-31"
                value={date}
                onChange={(e) => {
                  setDate(e.target.value)
                  changed()
                }}
                className="border p-2"
              />
            </label>
          )}
          {step === 2 && (
            <>
              <label>
                Venue{' '}
                <select
                  required
                  value={venueId}
                  onChange={(e) => {
                    setVenueId(e.target.value)
                    setTemplateId('')
                    changed()
                  }}
                >
                  <option value="">Choose venue</option>
                  {venues.data?.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
              {venues.loading && <p role="status">Loading venues...</p>}
              {venues.error && (
                <p role="alert">
                  {venues.error}
                  <button type="button" onClick={venues.reload}>
                    Retry
                  </button>
                </p>
              )}
              {!venues.loading && !venues.error && venues.data?.length === 0 && (
                <p>
                  Create a venue before creating an event. <Link to="/venues">Venues</Link>
                </p>
              )}
            </>
          )}
          {step === 3 && (
            <>
              <label>
                Layout Template{' '}
                <select
                  required
                  disabled={templates.loading}
                  value={templateId}
                  onChange={(e) => {
                    setTemplateId(e.target.value)
                    changed()
                  }}
                >
                  <option value="">Choose template</option>
                  {templates.data
                    ?.filter((t) => t.venueId === venueId)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                </select>
              </label>
              {templates.loading && <p role="status">Loading templates...</p>}
              {templates.error && (
                <p role="alert">
                  {templates.error}
                  <button type="button" onClick={templates.reload}>
                    Retry
                  </button>
                </p>
              )}
              {!templates.loading && !templates.error && templates.data?.length === 0 && (
                <p>No templates in this venue. Save a valid template first.</p>
              )}
            </>
          )}
          {step === 4 && (
            <section aria-label="Confirm event">
              <h2 className="font-semibold">Confirm event</h2>
              <p>
                {name} · {date}
              </p>
              <p>
                {venue?.name} · {template?.name}
              </p>
              <p>The latest saved template will be copied into an independent event snapshot.</p>
            </section>
          )}
          <div className="flex gap-4">
            {step > 0 && (
              <button type="button" onClick={() => setStep((s) => s - 1)}>
                Back
              </button>
            )}
            <button
              type="submit"
              disabled={!valid || pending}
              className="rounded bg-blue-600 p-2 text-white disabled:opacity-50"
            >
              {pending ? 'Creating...' : step === 4 ? 'Create Event' : 'Next'}
            </button>
          </div>
        </fieldset>
      </form>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </main>
  )
}
