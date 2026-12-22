import { describe, expect, it } from "vitest";
import {
  assertSavable,
  layoutIssues,
  parseLayoutDefinition,
  serializeTemplate,
} from "./layoutDefinition";
import {
  capacity,
  duplicateDefinition,
  duplicateObject,
  emptyDefinition,
  nextTableNumber,
  removeObject,
  transformObject,
} from "./layoutOperations";
import type { LayoutDefinition, TableObject } from "../types/layout";
const fixture = (): LayoutDefinition => ({
  ...emptyDefinition(),
  objects: [
    {
      id: "t",
      type: "table",
      number: 1,
      shape: "rectangle",
      width: 120,
      height: 70,
      x: 300,
      y: 250,
      rotation: 0,
    },
    { id: "c", type: "chair", tableId: "t", x: 400, y: 250, rotation: 0 },
    {
      id: "t2",
      type: "table",
      number: 3,
      shape: "circle",
      width: 80,
      height: 80,
      x: 600,
      y: 300,
      rotation: 0,
    },
  ],
});
describe("layout invariants and independent serialization", () => {
  it("derives capacity only from valid associations", () => {
    const d = fixture();
    d.objects.push({ id: "orphan", type: "chair", x: 10, y: 10, rotation: 0 });
    expect(capacity(d)).toBe(1);
    expect(capacity(d, "t2")).toBe(0);
    expect(layoutIssues(d).join()).toContain("assigned table");
    expect(() => assertSavable(d)).toThrow();
  });
  it("uses gaps for unique table numbering and rejects collisions", () => {
    expect(nextTableNumber(fixture())).toBe(2);
    expect(() => transformObject(fixture(), "t", { number: 3 })).toThrow(
      "unique",
    );
    expect(() => transformObject(fixture(), "t", { number: 1.5 })).toThrow(
      "integer",
    );
  });
  it("moves assigned chairs with their table and preserves individual movement", () => {
    let d = transformObject(fixture(), "t", { x: 320, y: 260 });
    expect(d.objects[1]).toMatchObject({ x: 420, y: 260 });
    d = transformObject(d, "c", { x: 450, y: 280 });
    d = transformObject(d, "t", { x: 330, y: 270 });
    expect(d.objects[1]).toMatchObject({ x: 460, y: 290 });
  });
  it("rotates chairs about the table center without scaling their offsets on resize", () => {
    let d = transformObject(fixture(), "t", { rotation: 90 });
    expect(d.objects[1].x).toBeCloseTo(300);
    expect(d.objects[1].y).toBeCloseTo(350);
    d = transformObject(d, "t", { width: 200, height: 100 });
    expect(d.objects[1].x).toBeCloseTo(300);
    expect(d.objects[1].y).toBeCloseTo(350);
    expect("width" in d.objects[1]).toBe(false);
    d = transformObject(d, "t", { rotation: 360 });
    expect(d.objects[1].x).toBeCloseTo(400);
    expect(d.objects[1].y).toBeCloseTo(250);
  });
  it("reassigns chairs and cascades deletion only for the assigned table", () => {
    const d = transformObject(fixture(), "c", { tableId: "t2" });
    expect(capacity(d, "t2")).toBe(1);
    expect(removeObject(d, "t").objects.map((o) => o.id)).toContain("c");
    expect(removeObject(d, "t2").objects.map((o) => o.id)).not.toContain("c");
    expect(() => transformObject(d, "c", { tableId: "missing" })).toThrow();
  });
  it("bounds dimensions, normalizes angles, preserves circles and rejects out-of-bounds movement", () => {
    let d = transformObject(fixture(), "t", { width: 1, rotation: -360 });
    expect(d.objects[0]).toMatchObject({ width: 20, rotation: 0 });
    d = transformObject(d, "t2", { width: 200, height: 90 });
    expect(d.objects[2]).toMatchObject({ width: 90, height: 90 });
    expect(() => transformObject(d, "t", { x: -1 })).toThrow("inside");
    expect(() => transformObject(d, "t", { rotation: NaN })).toThrow("finite");
  });
  it("duplicates tables and chairs independently with unique IDs and number", () => {
    const source = fixture();
    const { definition: d, selectedId } = duplicateObject(source, "t");
    expect(d.objects).toHaveLength(5);
    expect(d.objects[3]).toMatchObject({
      id: selectedId,
      number: 2,
      x: 324,
      y: 274,
    });
    expect(d.objects[4]).toMatchObject({ tableId: selectedId, x: 424, y: 274 });
    expect(new Set(d.objects.map((o) => o.id)).size).toBe(5);
    const changed = transformObject(d, selectedId, { number: 4 });
    expect((source.objects[0] as TableObject).number).toBe(1);
    expect((changed.objects[0] as TableObject).number).toBe(1);
  });
  it("duplicates a chair with its valid association and geometry without capacity", () => {
    let d = duplicateObject(fixture(), "c").definition;
    expect(capacity(d)).toBe(2);
    d.objects.push({
      id: "stage",
      type: "stage",
      x: 450,
      y: 400,
      width: 100,
      height: 50,
      rotation: 0,
    });
    d = duplicateObject(d, "stage").definition;
    expect(capacity(d)).toBe(2);
    expect(d.objects.at(-1)?.type).toBe("stage");
  });
  it("roundtrips the versioned envelope, raw legacy JSON and geometry", () => {
    const d = fixture();
    d.objects.push(
      {
        id: "w",
        type: "wall",
        width: 100,
        height: 20,
        x: 300,
        y: 400,
        rotation: 45,
      },
      {
        id: "p",
        type: "pillar",
        width: 40,
        height: 40,
        x: 500,
        y: 400,
        rotation: 0,
      },
    );
    const json = serializeTemplate("Club", d);
    expect(parseLayoutDefinition(json)).toEqual(d);
    expect(parseLayoutDefinition(JSON.stringify(d))).toEqual(d);
    const copy = duplicateDefinition(d);
    expect(copy.objects[1]).toMatchObject({ tableId: copy.objects[0].id });
    expect(copy.objects[0].id).not.toBe(d.objects[0].id);
    copy.objects[0].x = 400;
    expect(d.objects[0].x).toBe(300);
    expect(json).not.toContain("venueId");
    assertSavable(parseLayoutDefinition(json));
  });
  it("reports invalid legacy data without dropping it and rejects ambiguous IDs", () => {
    const d = fixture();
    d.objects.push({
      id: "legacy",
      type: "chair",
      x: 300,
      y: 300,
      rotation: 0,
      tableId: "missing",
    });
    const parsed = parseLayoutDefinition(JSON.stringify(d));
    expect(parsed.objects).toHaveLength(4);
    expect(layoutIssues(parsed).join()).toContain("legacy");
    expect(duplicateDefinition(parsed).objects[3]).toMatchObject({
      tableId: "missing",
    });
    d.objects.push({ ...d.objects[0] });
    expect(() => parseLayoutDefinition(JSON.stringify(d))).toThrow(
      "Duplicate object IDs",
    );
  });
});
