import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { venueRepository } from "../features/venues/repositories/SupabaseVenueRepository";
import { VenueForm } from "../features/venues/components/VenueForm";
import type { CreateVenueInput, Venue } from "../features/venues/types/venue";

export function VenuesPage() {
  const [venues, setVenues] = useState<Venue[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState<Venue | "new" | null>(null);
  const [status, setStatus] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    void venueRepository
      .findAll()
      .then((records) => {
        if (active) setVenues(records);
      })
      .catch((caught: unknown) => {
        if (active)
          setError(
            caught instanceof Error ? caught.message : "Unable to load venues.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  async function save(input: CreateVenueInput) {
    const saved =
      editing && editing !== "new"
        ? await venueRepository.update(editing.id, input)
        : await venueRepository.create(input);
    setVenues((current) => [
      saved,
      ...current.filter((venue) => venue.id !== saved.id),
    ]);
    setStatus(editing === "new" ? "Venue created." : "Venue updated.");
    setEditing(null);
  }

  return (
    <main className="mx-auto max-w-7xl space-y-6 p-4 sm:p-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Venues</h1>
        <Link to="/app" className="text-blue-700 underline">
          Layout editor
        </Link>
      </header>
      <button
        type="button"
        disabled={loading || !!error || editing !== null}
        onClick={() => {
          setStatus(undefined);
          setEditing("new");
        }}
        className="rounded bg-blue-600 px-4 py-2 text-white disabled:opacity-50"
      >
        + New Venue
      </button>
      {status && (
        <p role="status" className="text-green-700">
          {status}
        </p>
      )}
      {editing && (
        <VenueForm
          key={editing === "new" ? "new" : editing.id}
          venue={editing === "new" ? undefined : editing}
          onSave={save}
          onCancel={() => setEditing(null)}
        />
      )}
      {loading ? (
        <p role="status">Loading venues...</p>
      ) : error ? (
        <div role="alert">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => {
              setError(undefined);
              setLoading(true);
              setAttempt((value) => value + 1);
            }}
          >
            Retry
          </button>
        </div>
      ) : venues.length === 0 ? (
        <p>No venues yet. Create your first venue to get started.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {venues.map((venue) => (
            <article
              key={venue.id}
              className="space-y-3 rounded-lg border border-slate-200 bg-white p-4"
            >
              <h2 className="text-lg font-semibold">{venue.name}</h2>
              {venue.description && (
                <p className="whitespace-pre-wrap text-slate-600">
                  {venue.description}
                </p>
              )}
              <Link
                to={`/venues/${venue.id}`}
                className="rounded border px-3 py-2"
              >
                Open
              </Link>
              <button
                type="button"
                disabled={editing !== null}
                onClick={() => {
                  setStatus(undefined);
                  setEditing(venue);
                }}
                className="ml-3 rounded border px-3 py-2 disabled:opacity-50"
                aria-label={`Edit ${venue.name}`}
              >
                Edit
              </button>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
