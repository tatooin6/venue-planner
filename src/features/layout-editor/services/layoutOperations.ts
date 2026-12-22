import type {
  LayoutDefinition,
  LayoutObject,
  TableObject,
} from "../types/layout";
import { MIN_SIZE } from "./layoutDefinition";
export const emptyDefinition = (): LayoutDefinition => ({
  version: 1,
  width: 900,
  height: 560,
  objects: [],
});
export const nextTableNumber = (d: LayoutDefinition): number => {
  const used = new Set(
    d.objects.filter((o) => o.type === "table").map((o) => o.number),
  );
  let n = 1;
  while (used.has(n)) n++;
  return n;
};
export function capacity(d: LayoutDefinition, tableId?: string): number {
  const tables = new Set(
    d.objects.filter((o) => o.type === "table").map((o) => o.id),
  );
  return d.objects.filter(
    (o) =>
      o.type === "chair" &&
      o.tableId &&
      tables.has(o.tableId) &&
      (!tableId || o.tableId === tableId),
  ).length;
}
export function duplicateDefinition(d: LayoutDefinition): LayoutDefinition {
  const ids = new Map(d.objects.map((o) => [o.id, crypto.randomUUID()]));
  return {
    ...structuredClone(d),
    objects: d.objects.map((o) =>
      o.type === "chair"
        ? {
            ...o,
            id: ids.get(o.id)!,
            tableId: o.tableId ? (ids.get(o.tableId) ?? o.tableId) : undefined,
          }
        : { ...o, id: ids.get(o.id)! },
    ),
  };
}
function extents(o: LayoutObject): [number, number] {
  if (o.type === "chair") return [14, 14];
  const r = (o.rotation * Math.PI) / 180;
  return [
    (Math.abs(Math.cos(r)) * o.width + Math.abs(Math.sin(r)) * o.height) / 2,
    (Math.abs(Math.sin(r)) * o.width + Math.abs(Math.cos(r)) * o.height) / 2,
  ];
}
function inside(o: LayoutObject, d: LayoutDefinition): boolean {
  const [x, y] = extents(o);
  return (
    o.x >= x - 0.001 &&
    o.x <= d.width - x + 0.001 &&
    o.y >= y - 0.001 &&
    o.y <= d.height - y + 0.001
  );
}
export function transformObject(
  d: LayoutDefinition,
  id: string,
  patch: Partial<
    Pick<
      TableObject,
      "x" | "y" | "rotation" | "width" | "height" | "number" | "shape"
    >
  > & { tableId?: string },
): LayoutDefinition {
  const old = d.objects.find((o) => o.id === id);
  if (!old) throw new Error("Select an object first.");
  let updated = { ...old, ...patch } as LayoutObject;
  if (updated.type === "table") {
    if (
      !Number.isSafeInteger(updated.number) ||
      updated.number < 1 ||
      d.objects.some(
        (o) =>
          o.type === "table" &&
          o.id !== id &&
          o.number === (updated as TableObject).number,
      )
    )
      throw new Error("Table number must be a unique positive integer.");
  }
  if (updated.type === "chair") {
    if (
      patch.tableId !== undefined &&
      !d.objects.some((o) => o.type === "table" && o.id === patch.tableId)
    )
      throw new Error("Choose an existing table.");
  } else {
    let width = Math.max(MIN_SIZE, Math.min(d.width * 0.8, updated.width));
    let height = Math.max(MIN_SIZE, Math.min(d.height * 0.8, updated.height));
    if (updated.type === "table" && updated.shape === "circle")
      width = height = Math.min(width, height);
    updated = { ...updated, width, height };
  }
  updated.rotation = ((updated.rotation % 360) + 360) % 360;
  if (![updated.x, updated.y, updated.rotation].every(Number.isFinite))
    throw new Error("Transform values must be finite.");
  const angle = ((updated.rotation - old.rotation) * Math.PI) / 180;
  const objects = d.objects.map((o) => {
    if (o.id === id) return updated;
    if (old.type !== "table" || o.type !== "chair" || o.tableId !== id)
      return o;
    const dx = o.x - old.x,
      dy = o.y - old.y;
    return {
      ...o,
      x: updated.x + dx * Math.cos(angle) - dy * Math.sin(angle),
      y: updated.y + dx * Math.sin(angle) + dy * Math.cos(angle),
      rotation:
        (((o.rotation + updated.rotation - old.rotation) % 360) + 360) % 360,
    };
  });
  const changed = objects.filter((o, i) => o !== d.objects[i]);
  if (changed.some((o) => !inside(o, d)))
    throw new Error(
      "Keep the object and its assigned chairs inside the canvas.",
    );
  return { ...d, objects };
}
export function removeObject(
  d: LayoutDefinition,
  id: string,
): LayoutDefinition {
  return {
    ...d,
    objects: d.objects.filter(
      (o) => o.id !== id && !(o.type === "chair" && o.tableId === id),
    ),
  };
}
export function duplicateObject(
  d: LayoutDefinition,
  id: string,
): { definition: LayoutDefinition; selectedId: string } {
  const source = d.objects.find((o) => o.id === id);
  if (!source) throw new Error("Select an object first.");
  if (
    source.type === "chair" &&
    !d.objects.some((o) => o.type === "table" && o.id === source.tableId)
  )
    throw new Error("Assign this chair before duplicating it.");
  const selectedId = crypto.randomUUID();
  const originals = [
    source,
    ...d.objects.filter(
      (o) => source.type === "table" && o.type === "chair" && o.tableId === id,
    ),
  ];
  let copies = originals.map((o) => {
    if (o.id === source.id)
      return {
        ...o,
        id: selectedId,
        ...(o.type === "table" ? { number: nextTableNumber(d) } : {}),
      } as LayoutObject;
    return {
      ...o,
      id: crypto.randomUUID(),
      tableId: selectedId,
    } as LayoutObject;
  });
  const offsets = [
    [24, 24],
    [-24, -24],
    [24, -24],
    [-24, 24],
  ];
  const offset = offsets.find(([dx, dy]) =>
    copies.every((o) => inside({ ...o, x: o.x + dx, y: o.y + dy }, d)),
  );
  if (!offset)
    throw new Error(
      "Not enough space to duplicate this object. Move it away from the canvas edge.",
    );
  copies = copies.map((o) => ({
    ...o,
    x: o.x + offset[0],
    y: o.y + offset[1],
  }));
  return {
    definition: { ...d, objects: [...d.objects, ...copies] },
    selectedId,
  };
}
