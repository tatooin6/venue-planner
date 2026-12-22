export type TableShape = "rectangle" | "circle";
export interface BaseLayoutObject {
  id: string;
  x: number;
  y: number;
  rotation: number;
}
export interface SizedObject extends BaseLayoutObject {
  width: number;
  height: number;
}
export interface TableObject extends SizedObject {
  type: "table";
  number: number;
  shape: TableShape;
}
// Optional only while repairing a legacy document. Saving requires a valid tableId.
export interface ChairObject extends BaseLayoutObject {
  type: "chair";
  tableId?: string;
  number?: number;
}
export interface StageObject extends SizedObject {
  type: "stage";
}
export interface PillarObject extends SizedObject {
  type: "pillar";
}
export interface WallObject extends SizedObject {
  type: "wall";
}
export type LayoutObject =
  | TableObject
  | ChairObject
  | StageObject
  | PillarObject
  | WallObject;
export interface LayoutDefinition {
  version: 1;
  width: number;
  height: number;
  objects: LayoutObject[];
}
export interface LayoutTemplate {
  id: string;
  venueId: string;
  name: string;
  definition: LayoutDefinition;
  createdAt: string;
  updatedAt: string;
}
export interface CreateLayoutTemplateInput {
  venueId: string;
  name: string;
  definition: LayoutDefinition;
}
export interface SaveLayoutTemplateInput extends CreateLayoutTemplateInput {
  id: string;
}
