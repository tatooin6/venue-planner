import type { LayoutTemplate, SaveLayoutTemplateInput } from '../types/layout'

export interface LayoutRepository {
  save(layoutTemplate: SaveLayoutTemplateInput): Promise<LayoutTemplate>
  findById(id: string): Promise<LayoutTemplate | null>
  findAll(): Promise<LayoutTemplate[]>
  delete(id: string): Promise<void>
}
