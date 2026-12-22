import type { LayoutDefinition, LayoutObject } from "../types/layout";
const record = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const finite = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
export const MIN_SIZE = 20;
export const MAX_CANVAS = 4096;
export function isLayoutDefinition(v: unknown): v is LayoutDefinition {
  if (
    !record(v) ||
    v.version !== 1 ||
    !finite(v.width) ||
    !finite(v.height) ||
    v.width <= 0 ||
    v.height <= 0 ||
    !Array.isArray(v.objects)
  )
    return false;
  return v.objects.every((o: unknown) => {
    if (
      !record(o) ||
      typeof o.id !== "string" ||
      !o.id ||
      !finite(o.x) ||
      !finite(o.y) ||
      !finite(o.rotation)
    )
      return false;
    if (o.type === "chair")
      return (
        (o.tableId === undefined || typeof o.tableId === "string") &&
        (o.number === undefined || finite(o.number))
      );
    if (
      !["table", "stage", "pillar", "wall"].includes(String(o.type)) ||
      !finite(o.width) ||
      !finite(o.height) ||
      o.width <= 0 ||
      o.height <= 0
    )
      return false;
    return (
      o.type !== "table" ||
      (finite(o.number) && (o.shape === "rectangle" || o.shape === "circle"))
    );
  });
}
export function layoutIssues(d: LayoutDefinition): string[] {
  const issues: string[] = [];
  if (
    d.width < 100 ||
    d.height < 100 ||
    d.width > MAX_CANVAS ||
    d.height > MAX_CANVAS
  )
    issues.push("Canvas dimensions must be between 100 and 4096.");
  const ids = new Set<string>(),
    numbers = new Set<number>();
  const tables = new Set(
    d.objects.filter((o) => o.type === "table").map((o) => o.id),
  );
  for (const o of d.objects) {
    if (ids.has(o.id)) issues.push(`Duplicate object ID: ${o.id}.`);
    ids.add(o.id);
    if (o.x < 0 || o.y < 0 || o.x > d.width || o.y > d.height)
      issues.push(`Object ${o.id} has a center outside the canvas.`);
    if (o.type === "table") {
      if (
        !Number.isSafeInteger(o.number) ||
        o.number < 1 ||
        numbers.has(o.number)
      )
        issues.push(`Table ${o.id} needs a unique positive integer number.`);
      numbers.add(o.number);
      if (o.shape === "circle" && o.width !== o.height)
        issues.push(`Circular table ${o.id} must have equal width and height.`);
    }
    if (o.type === "chair") {
      if (!o.tableId || !tables.has(o.tableId))
        issues.push(
          `Chair ${o.id} needs an assigned table. Select it and choose a table.`,
        );
    } else if (
      o.width < MIN_SIZE ||
      o.height < MIN_SIZE ||
      o.width > d.width * 0.8 ||
      o.height > d.height * 0.8
    )
      issues.push(
        `Object ${o.id} dimensions must be at least 20 and at most 80% of the canvas.`,
      );
  }
  return issues;
}
export function assertSavable(d: LayoutDefinition): void {
  if (!isLayoutDefinition(d)) throw new Error("Invalid layout structure.");
  const issues = layoutIssues(d);
  if (issues.length) throw new Error(issues.join("\n"));
}
export function parseLayoutDefinition(json: string): LayoutDefinition {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }
  // Explicit conversion: old raw v1 definitions and the current template envelope.
  const definition =
    record(parsed) &&
    parsed.format === "venue-planner-template" &&
    parsed.version === 1
      ? parsed.definition
      : parsed;
  if (!isLayoutDefinition(definition))
    throw new Error(
      "The selected JSON is not a supported layout definition. Check version, object types and numeric fields.",
    );
  if (
    new Set(definition.objects.map((o) => o.id)).size !==
    definition.objects.length
  )
    throw new Error(
      "Duplicate object IDs prevent import. Correct the IDs and chair references in the JSON file.",
    );
  return structuredClone(definition);
}
export function serializeTemplate(
  name: string,
  definition: LayoutDefinition,
): string {
  // Select only domain fields. Never serialize Konva nodes, ownership or selection.
  const objects = definition.objects.map((o): LayoutObject => {
    const base = {
      id: o.id,
      type: o.type,
      x: o.x,
      y: o.y,
      rotation: o.rotation,
    };
    if (o.type === "chair")
      return { ...base, type: "chair", tableId: o.tableId, number: o.number };
    const size = { width: o.width, height: o.height };
    return o.type === "table"
      ? { ...base, ...size, type: "table", number: o.number, shape: o.shape }
      : { ...base, ...size, type: o.type };
  });
  return JSON.stringify(
    {
      format: "venue-planner-template",
      version: 1,
      name,
      definition: {
        version: 1,
        width: definition.width,
        height: definition.height,
        objects,
      },
    },
    null,
    2,
  );
}
