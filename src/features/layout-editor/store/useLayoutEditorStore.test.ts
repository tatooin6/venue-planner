import { beforeEach, expect, it } from "vitest";
import { useLayoutEditorStore as store } from "./useLayoutEditorStore";
import { layoutIssues } from "../services/layoutDefinition";
beforeEach(() => store.getState().resetLayout());
it("requires a table before adding a chair and enforces unique numbers after deletion", () => {
  store.getState().addChair();
  expect(store.getState().definition.objects).toHaveLength(0);
  expect(store.getState().error).toContain("Add a table");
  store.getState().addTable();
  store.getState().addTable();
  store.getState().deleteObject();
  store.getState().addTable();
  store.getState().addChair();
  expect(layoutIssues(store.getState().definition)).toEqual([]);
});
it("resets selection, identity, user context and errors on reset", () => {
  store.getState().addTable();
  store.getState().resetLayout();
  expect(store.getState()).toMatchObject({
    venueId: "",
    layoutTemplateId: undefined,
    selectedObjectId: undefined,
    error: undefined,
  });
  expect(store.getState().definition.objects).toHaveLength(0);
});
it("preserves repairable orphan chairs on loading", () => {
  store.getState().loadDefinition({
    version: 1,
    width: 900,
    height: 560,
    objects: [{ id: "legacy", type: "chair", x: 200, y: 200, rotation: 0 }],
  });
  expect(store.getState().definition.objects).toHaveLength(1);
  store.getState().addTable();
  const table = store.getState().selectedObjectId!;
  store.getState().updateObject("legacy", { tableId: table });
  expect(layoutIssues(store.getState().definition)).toEqual([]);
});
