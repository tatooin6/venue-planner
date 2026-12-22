import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { venueRepository } from "../features/venues/repositories/SupabaseVenueRepository";
import { layoutTemplateRepository } from "../features/layout-editor/repositories/SupabaseLayoutTemplateRepository";
import type { Venue } from "../features/venues/types/venue";
import type { LayoutTemplate } from "../features/layout-editor/types/layout";
import {
  capacity,
  duplicateDefinition,
} from "../features/layout-editor/services/layoutOperations";
import {
  layoutIssues,
  parseLayoutDefinition,
} from "../features/layout-editor/services/layoutDefinition";
import { downloadLayoutDefinition } from "../features/layout-editor/utils/layoutFile";
export function VenueDetailPage() {
  const { venueId = "" } = useParams(),
    navigate = useNavigate(),
    file = useRef<HTMLInputElement>(null);
  const [venue, setVenue] = useState<Venue | null>(),
    [templates, setTemplates] = useState<LayoutTemplate[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState<string>(),
    [pending, setPending] = useState(false),
    [attempt, setAttempt] = useState(0);
  const busy = useRef(false);
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const v = await venueRepository.findById(venueId);
        if (!active) return;
        setVenue(v);
        if (v) {
          const data = await layoutTemplateRepository.findByVenue(venueId);
          if (active) setTemplates(data);
        }
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : "Unable to load venue.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [venueId, attempt]);
  async function duplicate(t: LayoutTemplate) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setError(undefined);
    try {
      const definition = duplicateDefinition(t.definition);
      const issues = layoutIssues(definition);
      if (issues.length) {
        navigate(`/venues/${venueId}/layouts/new/edit`, {
          state: { name: `${t.name} copy`, definition },
        });
        return;
      }
      const copy = await layoutTemplateRepository.create({
        venueId,
        name: `${t.name} copy`,
        definition,
      });
      setTemplates((current) => [copy, ...current]);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to duplicate template.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-6">
      <Link to="/venues" className="text-blue-700 underline">
        Venues
      </Link>
      {loading ? (
        <p role="status">Loading venue...</p>
      ) : !venue && !error ? (
        <h1>Venue not found or not accessible.</h1>
      ) : (
        <>
          <h1 className="text-2xl font-semibold">{venue?.name}</h1>
          <p>{venue?.description}</p>
          {venue && (
            <>
              <h2 className="text-xl">Layout templates</h2>
              <Link
                className="text-blue-700 underline"
                to={`/venues/${venueId}/layouts/new/edit`}
              >
                + New Layout
              </Link>
              <button
                disabled={pending}
                className="ml-4"
                onClick={() => file.current?.click()}
              >
                Import Layout
              </button>
              <input
                ref={file}
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  try {
                    const definition = parseLayoutDefinition(await f.text());
                    navigate(`/venues/${venueId}/layouts/new/edit`, {
                      state: { definition, name: "Imported Layout" },
                    });
                  } catch (caught) {
                    setError(
                      caught instanceof Error
                        ? caught.message
                        : "Unable to import layout.",
                    );
                  }
                }}
              />
              {!templates.length && <p>No layout templates yet.</p>}
              <div className="grid gap-4 sm:grid-cols-2">
                {templates.map((t) => (
                  <article
                    key={t.id}
                    className="space-y-3 rounded border bg-white p-4"
                  >
                    <h3 className="font-semibold">{t.name}</h3>
                    <p>Capacity: {capacity(t.definition)}</p>
                    {layoutIssues(t.definition).length > 0 && (
                      <p>Requires correction before saving.</p>
                    )}
                    <div className="flex gap-4">
                      <Link to={`/venues/${venueId}/layouts/${t.id}/edit`}>
                        Edit
                      </Link>
                      <button
                        disabled={pending}
                        onClick={() => void duplicate(t)}
                      >
                        Duplicate
                      </button>
                      <button
                        onClick={() =>
                          downloadLayoutDefinition(
                            t.definition,
                            "layout-template.json",
                            t.name,
                          )
                        }
                      >
                        Export
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {error && (
        <div role="alert">
          <p className="text-red-700">{error}</p>
          <button
            onClick={() => {
              setError(undefined);
              setLoading(true);
              setAttempt((a) => a + 1);
            }}
          >
            Retry
          </button>
        </div>
      )}
    </main>
  );
}
