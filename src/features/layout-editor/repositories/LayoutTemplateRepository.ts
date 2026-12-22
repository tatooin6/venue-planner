import type {
  LayoutTemplate,
  CreateLayoutTemplateInput,
  SaveLayoutTemplateInput,
} from "../types/layout";
export interface LayoutTemplateRepository {
  findByVenue(venueId: string): Promise<LayoutTemplate[]>;
  findById(id: string): Promise<LayoutTemplate | null>;
  create(input: CreateLayoutTemplateInput): Promise<LayoutTemplate>;
  save(input: SaveLayoutTemplateInput): Promise<LayoutTemplate>;
  delete(id: string): Promise<void>;
}
