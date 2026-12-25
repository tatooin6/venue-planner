import { useCallback } from 'react'
import { Link } from 'react-router-dom'
import { eventRepository } from '../features/events/repositories/SupabaseEventRepository'
import { useAsyncData } from '../features/events/services/useAsyncData'
export function EventsPage() {
  const { data, loading, error, reload } = useAsyncData(
    useCallback(() => eventRepository.findAll(), []),
  )
  return (
    <main className="mx-auto max-w-6xl space-y-4 p-6">
      <nav className="flex gap-4">
        <Link to="/app">Home</Link>
        <Link to="/venues">Venues</Link>
      </nav>
      <h1 className="text-2xl font-semibold">Events</h1>
      <Link to="/events/new" className="text-blue-700 underline">
        + New Event
      </Link>
      {loading && <p role="status">Loading events...</p>}
      {error && (
        <p role="alert">
          {error}
          <button onClick={reload}>Retry</button>
        </p>
      )}
      {!loading && !error && data?.length === 0 && <p>No events yet. Create your first event.</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        {data?.map((e) => (
          <article className="rounded border bg-white p-4" key={e.id}>
            <h2 className="font-semibold">{e.name}</h2>
            <p>{e.date}</p>
            <Link to={`/events/${e.id}`}>Open</Link>
          </article>
        ))}
      </div>
    </main>
  )
}
