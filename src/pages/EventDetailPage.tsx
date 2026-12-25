import { useCallback, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { eventRepository } from '../features/events/repositories/SupabaseEventRepository'
import { useAsyncData } from '../features/events/services/useAsyncData'
import { availability, occupancyLabel, totals } from '../features/events/services/eventLayout'
import { ReservationForm } from '../features/reservations/components/ReservationForm'
import { LayoutSurface } from '../features/layout-editor/components/LayoutCanvas'
export function EventDetailPage() {
  const { eventId = '' } = useParams(),
    location = useLocation()
  const { data, loading, error, reload } = useAsyncData(
    useCallback(() => eventRepository.findById(eventId), [eventId]),
    true,
  )
  const [reserving, setReserving] = useState(false),
    [status, setStatus] = useState(
      (location.state as { created?: boolean } | null)?.created ? 'Event created.' : undefined,
    )
  if (!data)
    return (
      <main className="space-y-4 p-6">
        <Link to="/events">Events</Link>
        {loading ? (
          <p role="status">Loading event...</p>
        ) : error ? (
          <p role="alert">
            {error}
            <button onClick={reload}>Retry</button>
          </p>
        ) : (
          <h1>Event not found or not accessible.</h1>
        )}
      </main>
    )
  const summary = totals(data.tables),
    occupancy = Object.fromEntries(
      data.tables.map((t) => [
        t.sourceTableId,
        {
          label: `Table ${t.number}\n${t.reserved}/${t.capacity}\n${occupancyLabel(t)}`,
          fill: t.reserved === 0 ? '#e2e8f0' : availability(t) === 0 ? '#fecaca' : '#fef08a',
        },
      ]),
    )
  const layoutView = location.pathname.endsWith('/layout')
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-6">
      <nav className="flex flex-wrap gap-4">
        <Link to="/events">Events</Link>
        <Link to={`/venues/${data.event.venueId}`}>Venue</Link>
        <Link to={`/events/${eventId}`}>Overview</Link>
        <Link to={`/events/${eventId}/layout`}>Layout occupancy</Link>
      </nav>
      <h1 className="text-2xl font-semibold">{data.event.name}</h1>
      <p>
        {data.event.date} · {data.venueName}
      </p>
      <p aria-live="polite">
        Capacity: {summary.capacity} · Reserved: {summary.reserved} · Available: {summary.available}
      </p>
      {status && <p role="status">{status}</p>}
      {error && <p role="alert">{error}</p>}
      <button onClick={reload}>Refresh availability</button>
      {loading && <p role="status">Refreshing...</p>}
      {layoutView ? (
        <>
          <h2 className="text-xl">Layout occupancy (read-only)</h2>
          <p>Empty / Partial / Full labels accompany colors. This is the event snapshot.</p>
          <Link to={`/events/${eventId}/layout/edit`} className="text-blue-700 underline">
            Edit event geometry
          </Link>
          <LayoutSurface definition={data.event.layoutSnapshot} occupancy={occupancy} />
          <ul aria-label="Table occupancy">
            {data.tables.map((t) => (
              <li key={t.id}>
                Table {t.number} · {t.reserved}/{t.capacity} · {occupancyLabel(t)}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <table className="w-full border bg-white text-left">
            <caption>Table availability</caption>
            <thead>
              <tr>
                <th>Table</th>
                <th>Capacity</th>
                <th>Reserved</th>
                <th>Available</th>
              </tr>
            </thead>
            <tbody>
              {data.tables.map((t) => (
                <tr key={t.id}>
                  <th scope="row">Table {t.number}</th>
                  <td>{t.capacity}</td>
                  <td>{t.reserved}</td>
                  <td>{availability(t)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.tables.length === 0 && <p>This snapshot has no tables or capacity.</p>}
          {!reserving && (
            <button
              disabled={data.tables.length === 0}
              className="rounded bg-blue-600 p-2 text-white disabled:opacity-50"
              onClick={() => {
                setStatus(undefined)
                setReserving(true)
              }}
            >
              + New Reservation
            </button>
          )}
          {reserving && (
            <ReservationForm
              eventId={eventId}
              tables={data.tables}
              onCancel={() => setReserving(false)}
              onRefresh={reload}
              onSaved={() => {
                setReserving(false)
                setStatus('Reservation created.')
                reload()
              }}
            />
          )}
          <h2 className="text-xl">Reservations</h2>
          {data.reservations.length === 0 ? (
            <p>No reservations yet.</p>
          ) : (
            <ul className="space-y-3">
              {data.reservations.map((r) => (
                <li className="rounded border bg-white p-3" key={r.id}>
                  <h3 className="font-semibold">
                    {r.contact} · Table {data.tables.find((t) => t.id === r.eventTableId)?.number}
                  </h3>
                  <p>Guests: {r.guests.map((g) => g.name).join(', ')}</p>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  )
}
