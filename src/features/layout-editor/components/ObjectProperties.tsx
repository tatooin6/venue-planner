import { useLayoutEditorStore } from "../store/useLayoutEditorStore";
import { capacity } from "../services/layoutOperations";
export function ObjectProperties() {
  const { definition, selectedObjectId, updateObject, selectObject } =
    useLayoutEditorStore();
  const o = definition.objects.find((o) => o.id === selectedObjectId);
  return (
    <section className="space-y-3 rounded border bg-white p-4">
      <h2 className="font-semibold">Object properties</h2>
      {!o ? (
        <p>Select an object on the canvas.</p>
      ) : (
        <>
          <p>{o.type === "table" ? `Table ${o.number}` : o.type}</p>
          {o.type === "table" && (
            <>
              <label className="block">
                Number{" "}
                <input
                  key={`${o.id}-${o.number}`}
                  aria-label="Table number"
                  type="number"
                  min="1"
                  defaultValue={o.number}
                  onBlur={(e) =>
                    updateObject(o.id, { number: Number(e.target.value) })
                  }
                  className="border p-1"
                />
              </label>
              <label className="block">
                Shape{" "}
                <select
                  value={o.shape}
                  onChange={(e) =>
                    updateObject(o.id, {
                      shape: e.target.value as "rectangle" | "circle",
                    })
                  }
                >
                  <option value="rectangle">Rectangle</option>
                  <option value="circle">Circle</option>
                </select>
              </label>
              <p>Capacity: {capacity(definition, o.id)}</p>
            </>
          )}
          {o.type === "chair" && (
            <label>
              Assigned table{" "}
              <select
                value={o.tableId ?? ""}
                onChange={(e) =>
                  updateObject(o.id, { tableId: e.target.value })
                }
              >
                <option value="" disabled>
                  Choose a table
                </option>
                {definition.objects
                  .filter((t) => t.type === "table")
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      Table {t.number}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <p className="text-sm">
            Drag to move. Use corner handles to resize and the top circular
            handle to rotate.
          </p>
        </>
      )}
      <h3 className="font-semibold">Objects</h3>
      <ul>
        {definition.objects.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => selectObject(item.id)}
              className="text-blue-700 underline"
            >
              {item.type === "table" ? `Table ${item.number}` : item.type} ·{" "}
              {item.id.slice(0, 8)}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
