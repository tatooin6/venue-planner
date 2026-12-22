import { create } from "zustand";
import type {
  LayoutDefinition,
  LayoutTemplate,
  LayoutObject,
} from "../types/layout";
import {
  duplicateObject,
  emptyDefinition,
  nextTableNumber,
  removeObject,
  transformObject,
} from "../services/layoutOperations";
interface LayoutEditorState {
  layoutTemplateId?: string;
  venueId: string;
  layoutTemplateName: string;
  definition: LayoutDefinition;
  selectedObjectId?: string;
  error?: string;
  addTable: () => void;
  addChair: () => void;
  addGeometry: (type: "stage" | "pillar" | "wall") => void;
  moveObject: (id: string, x: number, y: number) => void;
  updateObject: (
    id: string,
    patch: Parameters<typeof transformObject>[2],
  ) => void;
  selectObject: (id?: string) => void;
  deleteObject: () => void;
  duplicateObject: () => void;
  loadLayoutTemplate: (template: LayoutTemplate) => void;
  loadDefinition: (d: LayoutDefinition, name?: string) => void;
  setName: (name: string) => void;
  resetLayout: () => void;
}
export const useLayoutEditorStore = create<LayoutEditorState>((set, get) => {
  function change(action: () => Partial<LayoutEditorState>) {
    try {
      set({ ...action(), error: undefined });
    } catch (e) {
      set({
        error: e instanceof Error ? e.message : "Unable to change layout.",
      });
    }
  }
  function add(type: LayoutObject["type"]) {
    change(() => {
      const { definition: d, selectedObjectId } = get();
      const id = crypto.randomUUID();
      let object: LayoutObject;
      if (type === "chair") {
        const table =
          d.objects.find(
            (o) => o.type === "table" && o.id === selectedObjectId,
          ) ?? d.objects.find((o) => o.type === "table");
        if (!table) throw new Error("Add a table before creating a chair.");
        object = {
          id,
          type,
          x: table.x,
          y: Math.min(d.height - 14, table.y + 60),
          rotation: 0,
          tableId: table.id,
        };
      } else if (type === "table")
        object = {
          id,
          type,
          x: 180,
          y: 150,
          rotation: 0,
          width: 120,
          height: 70,
          number: nextTableNumber(d),
          shape: "rectangle",
        };
      else
        object = {
          id,
          type,
          x: 200,
          y: 200,
          rotation: 0,
          width: type === "pillar" ? 40 : 160,
          height: type === "wall" ? 20 : 80,
        };
      return {
        definition: { ...d, objects: [...d.objects, object] },
        selectedObjectId: id,
      };
    });
  }
  return {
    venueId: "",
    layoutTemplateName: "Untitled Layout",
    definition: emptyDefinition(),
    addTable: () => add("table"),
    addChair: () => add("chair"),
    addGeometry: add,
    moveObject: (id, x, y) => get().updateObject(id, { x, y }),
    updateObject: (id, patch) =>
      change(() => ({
        definition: transformObject(get().definition, id, patch),
      })),
    selectObject: (selectedObjectId) =>
      set({ selectedObjectId, error: undefined }),
    deleteObject: () =>
      change(() => ({
        definition: removeObject(
          get().definition,
          get().selectedObjectId ?? "",
        ),
        selectedObjectId: undefined,
      })),
    duplicateObject: () =>
      change(() => {
        const result = duplicateObject(
          get().definition,
          get().selectedObjectId ?? "",
        );
        return {
          definition: result.definition,
          selectedObjectId: result.selectedId,
        };
      }),
    loadLayoutTemplate: (t) =>
      set({
        layoutTemplateId: t.id,
        venueId: t.venueId,
        layoutTemplateName: t.name,
        definition: structuredClone(t.definition),
        selectedObjectId: undefined,
        error: undefined,
      }),
    loadDefinition: (definition, name = "Imported Layout") =>
      set({
        layoutTemplateId: undefined,
        layoutTemplateName: name,
        definition: structuredClone(definition),
        selectedObjectId: undefined,
        error: undefined,
      }),
    setName: (layoutTemplateName) => set({ layoutTemplateName }),
    resetLayout: () =>
      set({
        layoutTemplateId: undefined,
        venueId: "",
        layoutTemplateName: "Untitled Layout",
        definition: emptyDefinition(),
        selectedObjectId: undefined,
        error: undefined,
      }),
  };
});
