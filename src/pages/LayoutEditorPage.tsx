import { useEffect, useRef, useState } from "react";
import {
  Link,
  useBlocker,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { LayoutCanvas } from "../features/layout-editor/components/LayoutCanvas";
import { ObjectProperties } from "../features/layout-editor/components/ObjectProperties";
import { useLayoutEditorStore } from "../features/layout-editor/store/useLayoutEditorStore";
import { layoutTemplateRepository } from "../features/layout-editor/repositories/SupabaseLayoutTemplateRepository";
import { venueRepository } from "../features/venues/repositories/SupabaseVenueRepository";
import {
  isLayoutDefinition,
  layoutIssues,
} from "../features/layout-editor/services/layoutDefinition";
import {
  emptyDefinition,
  capacity,
} from "../features/layout-editor/services/layoutOperations";
import { shouldDeleteSelection } from "../features/layout-editor/services/keyboard";

export function LayoutEditorPage() {
  const { venueId = "", layoutId = "" } = useParams();
  const state = useLayoutEditorStore(),
    location = useLocation(),
    navigate = useNavigate();
  const [loading, setLoading] = useState(true),
    [error, setError] = useState<string>(),
    [missing, setMissing] = useState(false),
    [saving, setSaving] = useState(false),
    [status, setStatus] = useState<string>();
  const [baseline, setBaseline] = useState("");
  const current = JSON.stringify({
    name: state.layoutTemplateName,
    definition: state.definition,
  });
  const dirty = !loading && !missing && !!baseline && current !== baseline;
  const blocker = useBlocker(dirty);
  const savingRef = useRef(false);
  useEffect(() => {
    let active = true;
    state.resetLayout();
    void (async () => {
      try {
        const venue = await venueRepository.findById(venueId);
        if (!active) return;
        if (!venue) {
          setMissing(true);
          return;
        }
        if (layoutId === "new") {
          const imported = location.state as {
            definition?: unknown;
            name?: string;
          } | null;
          const definition = imported?.definition ?? emptyDefinition();
          if (!isLayoutDefinition(definition))
            throw new Error("Invalid imported definition.");
          useLayoutEditorStore
            .getState()
            .loadDefinition(definition, imported?.name ?? "Untitled Layout");
          // Imported drafts should also prompt before leaving without saving.
          setBaseline(
            JSON.stringify({
              name: "Untitled Layout",
              definition: emptyDefinition(),
            }),
          );
        } else {
          const template = await layoutTemplateRepository.findById(layoutId);
          if (!active) return;
          if (!template || template.venueId !== venueId) {
            setMissing(true);
            return;
          }
          useLayoutEditorStore.getState().loadLayoutTemplate(template);
          setBaseline(
            JSON.stringify({
              name: template.name,
              definition: template.definition,
            }),
          );
        }
      } catch (e) {
        if (active)
          setError(e instanceof Error ? e.message : "Unable to load template.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
      useLayoutEditorStore.getState().resetLayout();
    };
    // Route and user changes remount this page through the router entry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [venueId, layoutId, location.state]);
  useEffect(() => {
    const unload = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const key = (e: KeyboardEvent) => {
      if (
        !savingRef.current &&
        useLayoutEditorStore.getState().selectedObjectId &&
        shouldDeleteSelection(e, e.target)
      ) {
        e.preventDefault();
        useLayoutEditorStore.getState().deleteObject();
      }
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("keydown", key);
    };
  }, [dirty]);
  async function save() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(undefined);
    setStatus(undefined);
    try {
      const input = {
        venueId,
        name: state.layoutTemplateName,
        definition: state.definition,
      };
      const result =
        layoutId === "new"
          ? await layoutTemplateRepository.create(input)
          : await layoutTemplateRepository.save({ ...input, id: layoutId });
      state.loadLayoutTemplate(result);
      setBaseline(
        JSON.stringify({ name: result.name, definition: result.definition }),
      );
      setStatus("Template saved.");
      if (layoutId === "new")
        navigate(`/venues/${venueId}/layouts/${result.id}/edit`, {
          replace: true,
        });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save template.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  if (loading)
    return (
      <main className="p-6" role="status">
        Loading template...
      </main>
    );
  if (missing)
    return (
      <main className="p-6">
        <h1>Template or venue not found or not accessible.</h1>
        <Link to="/venues">Venues</Link>
      </main>
    );
  const issues = layoutIssues(state.definition);
  return (
    <main className="mx-auto max-w-7xl space-y-4 p-6">
      <Link to={`/venues/${venueId}`} className="text-blue-700 underline">
        Back to venue
      </Link>
      <h1 className="text-2xl font-semibold">Layout editor</h1>
      {blocker.state === "blocked" && (
        <section
          role="alertdialog"
          aria-label="Unsaved changes"
          className="border bg-amber-50 p-4"
        >
          <p>Discard unsaved changes?</p>
          <button onClick={() => blocker.proceed()}>Discard and leave</button>
          <button className="ml-4" onClick={() => blocker.reset()}>
            Keep editing
          </button>
        </section>
      )}
      {error && (
        <p role="alert" className="whitespace-pre-wrap text-red-700">
          {error}
        </p>
      )}
      {status && <p role="status">{status}</p>}
      <fieldset
        disabled={saving || (!!error && !baseline)}
        className="space-y-4"
      >
        <label>
          Template name{" "}
          <input
            value={state.layoutTemplateName}
            onChange={(e) => state.setName(e.target.value)}
            className="rounded border p-2"
          />
        </label>
        <p>
          Capacity: {capacity(state.definition)} ·{" "}
          {dirty ? "Unsaved changes" : "No unsaved changes"}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => void save()}
            disabled={saving || issues.length > 0}
            className="rounded bg-blue-600 p-2 text-white disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Layout"}
          </button>
          <button onClick={state.addTable}>Add table</button>
          <button
            onClick={state.addChair}
            disabled={!state.definition.objects.some((o) => o.type === "table")}
          >
            Add chair
          </button>
          {(["stage", "pillar", "wall"] as const).map((type) => (
            <button key={type} onClick={() => state.addGeometry(type)}>
              Add {type}
            </button>
          ))}
          <button
            disabled={!state.selectedObjectId}
            onClick={state.duplicateObject}
          >
            Duplicate selected
          </button>
          <button
            disabled={!state.selectedObjectId}
            onClick={state.deleteObject}
          >
            Delete selected
          </button>
        </div>
        {!state.definition.objects.some((o) => o.type === "table") && (
          <p>Add a table before creating a chair.</p>
        )}
        {state.error && (
          <p role="alert" className="text-red-700">
            {state.error}
          </p>
        )}
        {issues.length > 0 && (
          <section role="alert" className="bg-amber-50 p-3">
            <h2>Correct these issues before saving</h2>
            <ul>
              {issues.map((issue, i) => (
                <li key={i}>{issue}</li>
              ))}
            </ul>
            <p>
              Use the object list to select and correct legacy objects. No
              chairs have been discarded or assigned automatically.
            </p>
          </section>
        )}
        <LayoutCanvas />
        <ObjectProperties />
      </fieldset>
    </main>
  );
}
