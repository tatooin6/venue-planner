import { EventsPage } from '../../pages/EventsPage'
import { EventDetailPage } from '../../pages/EventDetailPage'
import { EventGeometryPage } from '../../pages/EventGeometryPage'
import { EventWizard } from '../../features/events/components/EventWizard'
import { VenueDetailPage } from '../../pages/VenueDetailPage'
import { LayoutEditorPage } from '../../pages/LayoutEditorPage'
import { Fragment, type ReactNode } from 'react'
import { VenuesPage } from '../../pages/VenuesPage'
import { createBrowserRouter, Navigate, RouterProvider, useParams } from 'react-router-dom'
import { useAuth } from '../../features/auth/components/useAuth'
import { AppPage } from '../../pages/AppPage'
import { LoginPage } from '../../pages/LoginPage'

function RootRedirect() {
  const { session, isLoading } = useAuth()
  if (isLoading) return <main className="p-8">Loading session...</main>
  return <Navigate to={session ? '/app' : '/login'} replace />
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { session, isLoading } = useAuth()
  if (isLoading) return <main className="p-8">Loading session...</main>
  return session ? (
    <Fragment key={session.user.id}>{children}</Fragment>
  ) : (
    <Navigate to="/login" replace />
  )
}

function EditorEntry() {
  const { venueId, layoutId } = useParams()
  return <LayoutEditorPage key={`${venueId}:${layoutId}`} />
}
function VenueEntry() {
  const { venueId } = useParams()
  return <VenueDetailPage key={venueId} />
}
function EventEntry({ geometry = false }: { geometry?: boolean }) {
  const { eventId } = useParams()
  return geometry ? <EventGeometryPage key={eventId} /> : <EventDetailPage key={eventId} />
}
const router = createBrowserRouter([
  {
    path: '/events',
    element: (
      <ProtectedRoute>
        <EventsPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/events/new',
    element: (
      <ProtectedRoute>
        <EventWizard />
      </ProtectedRoute>
    ),
  },
  {
    path: '/events/:eventId',
    element: (
      <ProtectedRoute>
        <EventEntry />
      </ProtectedRoute>
    ),
  },
  {
    path: '/events/:eventId/layout',
    element: (
      <ProtectedRoute>
        <EventEntry />
      </ProtectedRoute>
    ),
  },
  {
    path: '/events/:eventId/layout/edit',
    element: (
      <ProtectedRoute>
        <EventEntry geometry />
      </ProtectedRoute>
    ),
  },
  { path: '/', element: <RootRedirect /> },
  { path: '/login', element: <LoginPage /> },
  {
    path: '/app',
    element: (
      <ProtectedRoute>
        <AppPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/venues',
    element: (
      <ProtectedRoute>
        <VenuesPage />
      </ProtectedRoute>
    ),
  },
  {
    path: '/venues/:venueId',
    element: (
      <ProtectedRoute>
        <VenueEntry />
      </ProtectedRoute>
    ),
  },
  {
    path: '/venues/:venueId/layouts/:layoutId/edit',
    element: (
      <ProtectedRoute>
        <EditorEntry />
      </ProtectedRoute>
    ),
  },
  { path: '*', element: <RootRedirect /> },
])
export function AppRouter() {
  return <RouterProvider router={router} />
}
