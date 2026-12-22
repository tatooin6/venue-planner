import type { LayoutDefinition } from "../types/layout";
import { serializeTemplate } from "../services/layoutDefinition";
export function downloadLayoutDefinition(
  definition: LayoutDefinition,
  filename: string,
  name = "Layout",
): void {
  const url = URL.createObjectURL(
    new Blob([serializeTemplate(name, definition)], {
      type: "application/json",
    }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
