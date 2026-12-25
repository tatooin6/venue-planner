import { useEffect, useRef } from 'react'
import Konva from 'konva'
import { Circle, Group, Layer, Rect, Stage, Text, Transformer } from 'react-konva'
import { useLayoutEditorStore } from '../store/useLayoutEditorStore'
import type { LayoutDefinition, LayoutObject } from '../types/layout'

interface SurfaceProps {
  definition: LayoutDefinition
  selectedObjectId?: string
  onSelect?: (id?: string) => void
  onTransform?: (
    id: string,
    patch: { x: number; y: number; rotation: number; width?: number; height?: number },
  ) => LayoutDefinition
  occupancy?: Record<string, { label: string; fill: string }>
}
function ObjectNode({
  object: o,
  selected,
  definition,
  onSelect,
  onTransform,
  occupancy,
}: SurfaceProps & { object: LayoutObject; selected: boolean }) {
  const node = useRef<Konva.Group>(null),
    transformer = useRef<Konva.Transformer>(null)

  useEffect(() => {
    if (selected && node.current) transformer.current?.nodes([node.current])
  }, [selected, o])
  const width = o.type === 'chair' ? 28 : o.width,
    height = o.type === 'chair' ? 28 : o.height
  const baseLabel =
    o.type === 'table'
      ? `T${o.number}`
      : o.type === 'chair'
        ? (() => {
            const t = definition.objects.find((t) => t.type === 'table' && t.id === o.tableId)
            return t?.type === 'table' ? `T${t.number}` : '?'
          })()
        : o.type
  const label = occupancy?.[o.id]?.label ?? baseLabel
  const fill =
    occupancy?.[o.id]?.fill ??
    (o.type === 'table'
      ? '#cbd5e1'
      : o.type === 'chair'
        ? '#f8fafc'
        : o.type === 'stage'
          ? '#bfdbfe'
          : '#94a3b8')
  const commit = () => {
    const n = node.current!
    const patch = {
      x: n.x(),
      y: n.y(),
      rotation: n.rotation(),
      ...(o.type !== 'chair' ? { width: width * n.scaleX(), height: height * n.scaleY() } : {}),
    }
    n.scale({ x: 1, y: 1 })
    if (!onTransform) return
    const result = onTransform(o.id, patch)
    // A rejected transform must restore the visual node, even if domain data is unchanged.
    const saved = result.objects.find((item) => item.id === o.id)!
    n.position({ x: saved.x, y: saved.y })
    n.rotation(saved.rotation)
    transformer.current?.forceUpdate()
  }
  return (
    <>
      <Group
        ref={node}
        x={o.x}
        y={o.y}
        width={width}
        height={height}
        offsetX={width / 2}
        offsetY={height / 2}
        rotation={o.rotation}
        draggable={!!onTransform}
        onClick={onSelect ? () => onSelect(o.id) : undefined}
        onTap={onSelect ? () => onSelect(o.id) : undefined}
        onDragMove={onTransform ? commit : undefined}
        onDragEnd={onTransform ? commit : undefined}
        onTransformEnd={onTransform ? commit : undefined}
      >
        {o.type === 'table' && o.shape === 'circle' ? (
          <Circle
            x={width / 2}
            y={height / 2}
            radius={width / 2}
            fill={fill}
            stroke={selected ? '#2563eb' : '#475569'}
          />
        ) : (
          <Rect
            width={width}
            height={height}
            fill={fill}
            stroke={selected ? '#2563eb' : '#475569'}
            cornerRadius={3}
          />
        )}
        <Text
          listening={false}
          text={label}
          width={width}
          height={height}
          align="center"
          verticalAlign="middle"
          fontSize={o.type === 'chair' ? 10 : 16}
          fill={o.type === 'chair' ? '#64748b' : '#0f172a'}
        />
      </Group>
      {selected && onTransform && (
        <Transformer
          ref={transformer}
          resizeEnabled={o.type !== 'chair'}
          enabledAnchors={['top-left', 'top-right', 'bottom-left', 'bottom-right']}
          centeredScaling
          flipEnabled={false}
          keepRatio={o.type === 'table' && o.shape === 'circle'}
          rotateEnabled
          rotateAnchorOffset={30}
          rotateAnchorCursor="grab"
          boundBoxFunc={(old, next) =>
            Math.abs(next.width) < 20 ||
            Math.abs(next.height) < 20 ||
            Math.abs(next.width) > definition.width * 0.8 ||
            Math.abs(next.height) > definition.height * 0.8
              ? old
              : next
          }
        />
      )}
    </>
  )
}
export function LayoutSurface(props: SurfaceProps) {
  const { definition, selectedObjectId, onSelect } = props
  return (
    <div
      className="overflow-auto rounded border border-slate-300 bg-white"
      aria-label={props.onTransform ? 'Editable layout canvas' : 'Read-only layout canvas'}
    >
      <Stage
        width={definition.width}
        height={definition.height}
        onMouseDown={
          onSelect
            ? (e) => {
                if (e.target === e.target.getStage()) onSelect()
              }
            : undefined
        }
        onTouchStart={
          onSelect
            ? (e) => {
                if (e.target === e.target.getStage()) onSelect()
              }
            : undefined
        }
      >
        <Layer>
          {definition.objects.map((o) => (
            <ObjectNode
              key={o.id}
              {...props}
              object={o}
              selected={!!props.onTransform && o.id === selectedObjectId}
            />
          ))}
        </Layer>
      </Stage>
    </div>
  )
}
export function LayoutCanvas() {
  const { definition, selectedObjectId, selectObject, updateObject } = useLayoutEditorStore()
  return (
    <LayoutSurface
      definition={definition}
      selectedObjectId={selectedObjectId}
      onSelect={selectObject}
      onTransform={(id, patch) => {
        updateObject(id, patch)
        return useLayoutEditorStore.getState().definition
      }}
    />
  )
}
