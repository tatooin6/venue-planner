import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useBlocker, useParams } from 'react-router-dom'
import { eventRepository } from '../features/events/repositories/SupabaseEventRepository'
import { useAsyncData } from '../features/events/services/useAsyncData'
import { LayoutSurface } from '../features/layout-editor/components/LayoutCanvas'
import { transformObject } from '../features/layout-editor/services/layoutOperations'
import type { Event } from '../features/events/types'
function GeometryEditor({ event }: { event: Event }) {
  const [definition, setDefinition] = useState(() => structuredClone(event.layoutSnapshot)),
    [baseline, setBaseline] = useState(() => JSON.stringify(event.layoutSnapshot)),
    [revision, setRevision] = useState(event.revision),
    [selected, setSelected] = useState<string>(),
    [pending, setPending] = useState(false),
    [error, setError] = useState<string>(),
    [status, setStatus] = useState<string>()
  const busy = useRef(false),
    dirty = JSON.stringify(definition) !== baseline,
    blocker = useBlocker(dirty || pending)
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty || pending) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', unload)
    return () => window.removeEventListener('beforeunload', unload)
  }, [dirty, pending])
  async function save() {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError(undefined)
    setStatus(undefined)
    try {
      const saved = await eventRepository.saveGeometry(event.id, revision, definition)
      setDefinition(saved.layoutSnapshot)
      setBaseline(JSON.stringify(saved.layoutSnapshot))
      setRevision(saved.revision)
      setStatus('Event geometry saved. The source template is unchanged.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save geometry.')
    } finally {
      busy.current = false
      setPending(false)
    }
  }
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-6">
      <Link to={`/events/${event.id}/layout`}>Back to occupancy</Link>
      <Link className="ml-4" to={`/events/${event.id}`}>
        Overview
      </Link>
      <h1 className="text-2xl font-semibold">Edit event geometry: {event.name}</h1>
      <p>
        Geometry only: drag, rotate or resize existing objects. Tables, chair assignments, numbers
        and capacity are fixed. This never modifies the source template.
      </p>
      {blocker.state === 'blocked' && (
        <section role="alertdialog" aria-label="Unsaved geometry">
          <p>
            {pending
              ? 'A save is in progress. Stay until it finishes.'
              : 'Discard unsaved geometry?'}
          </p>
          <button disabled={pending} onClick={() => blocker.proceed()}>
            Discard and leave
          </button>
          <button className="ml-4" onClick={() => blocker.reset()}>
            Keep editing
          </button>
        </section>
      )}
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      <p>{dirty ? 'Unsaved changes' : 'No unsaved changes'}</p>
      <button
        disabled={pending || !dirty}
        onClick={() => void save()}
        className="rounded bg-blue-600 p-2 text-white disabled:opacity-50"
      >
        {pending ? 'Saving...' : 'Save event geometry'}
      </button>
      <LayoutSurface
        definition={definition}
        selectedObjectId={selected}
        onSelect={pending ? undefined : setSelected}
        onTransform={
          pending
            ? undefined
            : (id, patch) => {
                try {
                  const next = transformObject(definition, id, patch)
                  setDefinition(next)
                  setError(undefined)
                  setStatus(undefined)
                  return next
                } catch (e) {
                  setError(e instanceof Error ? e.message : 'Invalid geometry.')
                  return definition
                }
              }
        }
      />
    </main>
  )
}
export function EventGeometryPage() {
  const { eventId = '' } = useParams()
  const { data, loading, error, reload } = useAsyncData(
    useCallback(() => eventRepository.findById(eventId), [eventId]),
  )
  if (loading)
    return (
      <main className="p-6" role="status">
        Loading event layout...
      </main>
    )
  if (error)
    return (
      <main className="p-6" role="alert">
        {error}
        <button onClick={reload}>Retry</button>
        <Link to="/events">Events</Link>
      </main>
    )
  return data ? (
    <GeometryEditor key={eventId} event={data.event} />
  ) : (
    <main className="p-6">
      Event not found or not accessible. <Link to="/events">Events</Link>
    </main>
  )
}
