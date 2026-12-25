// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it, vi } from 'vitest'
const captures = vi.hoisted(() => ({ groups: vi.fn(), stage: vi.fn(), shapes: vi.fn() }))
vi.mock('react-konva', async () => {
  const React = await import('react')
  const Group = React.forwardRef(
    ({ children, draggable, onClick, ...props }: Record<string, unknown>, _ref) => {
      captures.groups({ draggable, onClick, ...props })
      return React.createElement(
        'div',
        { 'data-group': true, 'data-draggable': String(draggable), onClick },
        children as React.ReactNode,
      )
    },
  )
  const Stage = ({ children, ...props }: Record<string, unknown>) => {
    captures.stage(props)
    return React.createElement('div', { 'data-stage': true }, children as React.ReactNode)
  }
  const Layer = ({ children }: { children: React.ReactNode }) =>
    React.createElement('div', {}, children)
  const Shape = (props: Record<string, unknown>) => {
    captures.shapes(props)
    return React.createElement('span', { 'data-shape': true })
  }
  const Text = ({ text }: { text: string }) => React.createElement('span', {}, text)
  const Transformer = React.forwardRef((_props, _ref) =>
    React.createElement('span', { 'data-transformer': true }),
  )
  return { Group, Stage, Layer, Rect: Shape, Circle: Shape, Text, Transformer }
})
import { LayoutSurface } from './LayoutCanvas'
import { useLayoutEditorStore } from '../store/useLayoutEditorStore'
import type { LayoutDefinition } from '../types/layout'
const definition: LayoutDefinition = {
  version: 1,
  width: 900,
  height: 560,
  objects: [
    {
      id: 't',
      type: 'table',
      number: 1,
      shape: 'circle',
      width: 100,
      height: 100,
      x: 300,
      y: 300,
      rotation: 0,
    },
    { id: 'c', type: 'chair', tableId: 't', x: 300, y: 400, rotation: 0 },
    { id: 's', type: 'stage', width: 200, height: 50, x: 600, y: 200, rotation: 0 },
  ],
}
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
const host = document.createElement('div')
document.body.append(host)
let root = createRoot(host)
afterEach(async () => {
  await act(async () => root.unmount())
  root = createRoot(host)
  captures.groups.mockClear()
  captures.stage.mockClear()
  captures.shapes.mockClear()
})
it('renders the full snapshot and occupancy with no drag, transform, selection or editor mutations', async () => {
  useLayoutEditorStore.getState().loadDefinition(definition)
  useLayoutEditorStore.getState().selectObject('s')
  const before = structuredClone(useLayoutEditorStore.getState().definition)
  await act(async () =>
    root.render(
      <LayoutSurface
        definition={definition}
        selectedObjectId="t"
        occupancy={{ t: { label: 'Table 1\n1/1\nFull', fill: '#fecaca' } }}
      />,
    ),
  )
  expect(host.textContent).toContain('1/1')
  expect(host.textContent).toContain('Full')
  expect(captures.shapes.mock.calls.some(([props]) => props.fill === '#fecaca')).toBe(true)
  expect(host.textContent).toContain('stage')
  expect(host.querySelectorAll('[data-group]')).toHaveLength(3)
  expect(host.querySelector('[data-transformer]')).toBeNull()
  for (const [props] of captures.groups.mock.calls) {
    expect(props.draggable).toBe(false)
    expect(props.onClick).toBeUndefined()
    expect(props.onDragEnd).toBeUndefined()
    expect(props.onTransformEnd).toBeUndefined()
  }
  expect(captures.stage.mock.calls.at(-1)?.[0].onMouseDown).toBeUndefined()
  await act(async () => {
    host.querySelector('[data-group]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }))
  })
  expect(useLayoutEditorStore.getState().definition).toEqual(before)
  expect(useLayoutEditorStore.getState().selectedObjectId).toBe('s')
})
it('enables controlled geometry gestures only when explicitly provided', async () => {
  const select = vi.fn(),
    change = vi.fn(() => definition)
  await act(async () =>
    root.render(
      <LayoutSurface
        definition={definition}
        selectedObjectId="t"
        onSelect={select}
        onTransform={change}
      />,
    ),
  )
  expect(host.querySelector('[data-transformer]')).toBeTruthy()
  expect(captures.groups.mock.calls.at(-1)?.[0].draggable).toBe(true)
  await act(async () => {
    ;(host.querySelector('[data-group]') as HTMLElement).click()
  })
  expect(select).toHaveBeenCalledWith('t')
  expect(change).not.toHaveBeenCalled()
})
