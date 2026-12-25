import { Link } from 'react-router-dom'
import { TicketPreview } from '../features/dev-tools/components/TicketPreview'
export function AppPage() {
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-6">
      <Link to="/events" className="text-blue-700 underline">
        Events
      </Link>

      <h1 className="text-2xl font-semibold">Venue Planner</h1>
      <p>Choose a venue to manage and edit its layout templates.</p>
      <Link className="text-blue-700 underline" to="/venues">
        Open Venues
      </Link>
      <TicketPreview />
    </main>
  )
}
