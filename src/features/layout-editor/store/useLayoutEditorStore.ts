import { create } from 'zustand'
import type { ChairObject, LayoutDefinition, LayoutTemplate, TableObject } from '../types/layout'

const canvasSize = { width: 900, height: 560 }
const defaultVenueId = '00000000-0000-0000-0000-000000000000'

interface LayoutEditorState {
  layoutTemplateId?: string
  venueId: string
  layoutTemplateName: string
  definition: LayoutDefinition
  selectedObjectId?: string
  addTable: () => void
  addChair: () => void
  moveObject: (id: string, x: number, y: number) => void
  selectObject: (id?: string) => void
  deleteObject: () => void
  loadLayoutTemplate: (layoutTemplate: LayoutTemplate) => void
  loadDefinition: (definition: LayoutDefinition, name?: string) => void
  resetLayout: () => void
}

const emptyDefinition = (): LayoutDefinition => ({ version: 1, ...canvasSize, objects: [] })

export const useLayoutEditorStore = create<LayoutEditorState>((set) => ({
  venueId: defaultVenueId,
  layoutTemplateName: 'Untitled Layout',
  definition: emptyDefinition(),
  addTable: () =>
    set((state) => {
      const table: TableObject = {
        id: crypto.randomUUID(), type: 'table', number: state.definition.objects.filter((object) => object.type === 'table').length + 1,
        shape: 'rectangle', width: 120, height: 70, x: 180, y: 150, rotation: 0,
      }
      return { definition: { ...state.definition, objects: [...state.definition.objects, table] }, selectedObjectId: table.id }
    }),
  addChair: () =>
    set((state) => {
      const chair: ChairObject = { id: crypto.randomUUID(), type: 'chair', x: 120, y: 120, rotation: 0 }
      return { definition: { ...state.definition, objects: [...state.definition.objects, chair] }, selectedObjectId: chair.id }
    }),
  moveObject: (id, x, y) => set((state) => ({
    definition: {
      ...state.definition,
      objects: state.definition.objects.map((object) => object.id === id ? { ...object, x, y } : object),
    },
  })),
  selectObject: (selectedObjectId) => set({ selectedObjectId }),
  deleteObject: () => set((state) => ({
    definition: { ...state.definition, objects: state.definition.objects.filter((object) => object.id !== state.selectedObjectId) },
    selectedObjectId: undefined,
  })),
  loadLayoutTemplate: (layoutTemplate) => set({ layoutTemplateId: layoutTemplate.id, venueId: layoutTemplate.venueId, layoutTemplateName: layoutTemplate.name, definition: layoutTemplate.definition, selectedObjectId: undefined }),
  loadDefinition: (definition, name = 'Imported Layout') => set({ layoutTemplateId: undefined, layoutTemplateName: name, definition, selectedObjectId: undefined }),
  resetLayout: () => set({ layoutTemplateId: undefined, layoutTemplateName: 'Untitled Layout', definition: emptyDefinition(), selectedObjectId: undefined }),
}))
