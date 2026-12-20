import { memo, useState } from "react";
import { Circle, Line, Rect, Shape, Text } from "react-konva";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import type { SiteElement, SiteShape } from "@/types/site";
import { edgeMidpoints, insertVertex, moveVertex, pointsAlong, removeVertex, shapeBounds, toPoints, translateShape } from "@/lib/siteShapes";
import type { Point } from "@/lib/siteGeometry";
import { resolvedType } from "./elementTypes";

/** Leaf highlights on scalloped lines (hedges): light and dark tufts on the fill. */
const LEAF_LIGHT = "rgba(255,255,255,0.16)";
const LEAF_DARK = "rgba(20,60,30,0.22)";

/** Tufts at irregular but stable spots (golden-angle steps), so the band does not look like a chain of beads. */
function leafTufts(blobs: Point[], r: number) {
  const light: (Point & { r: number })[] = [];
  const dark: (Point & { r: number })[] = [];
  blobs.forEach((b, i) => {
    const a = i * 2.39996;
    const d = r * (0.25 + 0.2 * ((i * 7) % 5) / 4);
    light.push({ x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d, r: r * (0.24 + 0.08 * ((i * 3) % 4) / 3) });
    if (i % 3 !== 1) dark.push({ x: b.x - Math.cos(a + 0.9) * d, y: b.y - Math.sin(a + 0.9) * d, r: r * 0.22 });
  });
  return { light, dark };
}

function blobPath(ctx: Konva.Context, blobs: Point[], r: number) {
  ctx.beginPath();
  for (const b of blobs) {
    ctx.moveTo(b.x + r, b.y);
    ctx.arc(b.x, b.y, r, 0, Math.PI * 2, false);
  }
  ctx.closePath();
}

/** Selection colour (sky-500): distinct from every element fill. */
export const SELECT_COLOR = "#0ea5e9";

/** Outline of elements marked for removal (red-600). */
export const REMOVE_COLOR = "#dc2626";

/** Name on every element node, so clicks can tell elements from the background. */
export const ELEMENT_NODE = "site-element";

interface ElementNodeProps {
  element: SiteElement;
  /** Screen pixels per metre. */
  scale: number;
  selected: boolean;
  draggable: boolean;
  onSelect: (id: string) => void;
  onShapeChange: (id: string, shape: SiteShape) => void;
}

/** One element on the canvas, drawn from its registry style. */
export const ElementNode = memo(function ElementNode({ element, scale, selected, draggable, onSelect, onShapeChange }: ElementNodeProps) {
  const { style } = resolvedType(element);
  const px = (n: number) => n / scale;
  const shape = element.shape;
  const status = element.status ?? "existing";
  // Planned: faded with a dashed outline. To remove: red outline (plus a cross, see RemoveMark).
  const baseStroke = status === "remove" ? REMOVE_COLOR : style.stroke;
  const stroke = selected ? SELECT_COLOR : baseStroke;
  const outline = px(selected ? Math.max(style.strokeWidthPx, 2) : status === "remove" ? Math.max(style.strokeWidthPx, 2) : style.strokeWidthPx);
  const dash = (status === "planned" ? style.dash ?? [6, 4] : style.dash)?.map(px);
  const opacity = status === "planned" ? 0.55 : status === "remove" ? 0.7 : 1;

  const common = {
    id: element.id,
    name: ELEMENT_NODE,
    opacity,
    draggable,
    onClick: (e: KonvaEventObject<MouseEvent>) => { e.cancelBubble = true; onSelect(element.id); },
    onTap: (e: KonvaEventObject<TouchEvent>) => { e.cancelBubble = true; onSelect(element.id); },
    onMouseEnter: (e: KonvaEventObject<MouseEvent>) => {
      const stage = e.target.getStage();
      if (stage && draggable) stage.container().style.cursor = "move";
    },
    onMouseLeave: (e: KonvaEventObject<MouseEvent>) => {
      const stage = e.target.getStage();
      if (stage) stage.container().style.cursor = "";
    },
  };

  switch (shape.type) {
    case "rect":
      return (
        <Rect
          {...common}
          x={shape.cx}
          y={shape.cy}
          width={shape.w}
          height={shape.h}
          offsetX={shape.w / 2}
          offsetY={shape.h / 2}
          rotation={shape.rotationDeg}
          fill={style.fill}
          stroke={stroke}
          strokeWidth={outline}
          dash={dash}
          onDragEnd={(e) => onShapeChange(element.id, { ...shape, cx: e.target.x(), cy: e.target.y() })}
          onTransformEnd={(e) => {
            const node = e.target as Konva.Rect;
            const next: SiteShape = {
              type: "rect",
              cx: node.x(),
              cy: node.y(),
              w: Math.max(0.05, shape.w * Math.abs(node.scaleX())),
              h: Math.max(0.05, shape.h * Math.abs(node.scaleY())),
              rotationDeg: node.rotation(),
            };
            node.scale({ x: 1, y: 1 });
            onShapeChange(element.id, next);
          }}
        />
      );
    case "circle":
      return (
        <Circle
          {...common}
          x={shape.cx}
          y={shape.cy}
          radius={shape.r}
          fill={style.fill}
          stroke={stroke}
          strokeWidth={outline}
          dash={dash}
          onDragEnd={(e) => onShapeChange(element.id, { ...shape, cx: e.target.x(), cy: e.target.y() })}
          onTransformEnd={(e) => {
            const node = e.target as Konva.Circle;
            const r = Math.max(0.05, shape.r * Math.max(Math.abs(node.scaleX()), Math.abs(node.scaleY())));
            node.scale({ x: 1, y: 1 });
            onShapeChange(element.id, { ...shape, cx: node.x(), cy: node.y(), r });
          }}
        />
      );
    case "polygon":
      return (
        <Line
          {...common}
          points={shape.points}
          closed
          fill={style.fill}
          stroke={stroke}
          strokeWidth={outline}
          dash={dash}
          lineJoin="round"
          onDragEnd={(e) => {
            const node = e.target;
            const dx = node.x();
            const dy = node.y();
            node.position({ x: 0, y: 0 }); // the points carry the position
            onShapeChange(element.id, translateShape(shape, dx, dy));
          }}
        />
      );
    case "polyline": {
      // Never thinner than its outline width on screen, so a fence stays visible when zoomed out.
      const width = Math.max(shape.width, px(style.strokeWidthPx * (style.scalloped ? 4 : 1.5)));
      const onDragEnd = (e: KonvaEventObject<DragEvent>) => {
        const node = e.target;
        const dx = node.x();
        const dy = node.y();
        node.position({ x: 0, y: 0 });
        onShapeChange(element.id, translateShape(shape, dx, dy));
      };
      const halo = selected && (
        <Line points={shape.points} stroke={SELECT_COLOR} strokeWidth={width + px(4)} lineCap="round" lineJoin="round" listening={false} />
      );
      if (style.scalloped) {
        // Overlapping blobs along the line: their union is a band with a scalloped edge.
        // The outline is stroked first and the fill drawn over it, so only its outer half shows.
        const r = width / 2;
        const blobs = pointsAlong(shape.points, r);
        const leaves = leafTufts(blobs, r);
        const hitR = Math.max(r, px(6));
        return (
          <>
            {halo}
            <Shape
              {...common}
              fill={style.fill}
              stroke={baseStroke}
              strokeWidth={outline * 2}
              dash={dash}
              fillAfterStrokeEnabled
              sceneFunc={(ctx, node) => {
                blobPath(ctx, blobs, r);
                ctx.fillStrokeShape(node);
                // Leaf texture: lighter and darker tufts scattered over the band.
                for (const [tufts, color] of [[leaves.light, LEAF_LIGHT], [leaves.dark, LEAF_DARK]] as const) {
                  ctx.beginPath();
                  for (const c of tufts) {
                    ctx.moveTo(c.x + c.r, c.y);
                    ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2, false);
                  }
                  ctx.setAttr("fillStyle", color);
                  ctx.fill();
                }
              }}
              hitFunc={(ctx, node) => {
                blobPath(ctx, blobs, hitR);
                ctx.fillStrokeShape(node);
              }}
              onDragEnd={onDragEnd}
            />
          </>
        );
      }
      return (
        <>
          {halo}
          <Line
            {...common}
            points={shape.points}
            stroke={status === "remove" ? REMOVE_COLOR : style.stroke}
            strokeWidth={width}
            hitStrokeWidth={Math.max(width, px(12))}
            dash={dash}
            lineCap={dash ? "butt" : "round"}
            lineJoin="round"
            onDragEnd={onDragEnd}
          />
        </>
      );
    }
  }
});

interface VertexEditorProps {
  element: SiteElement;
  scale: number;
  onShapeChange: (id: string, shape: SiteShape) => void;
}

/**
 * Handles for polygons and lines: drag a corner to move it, drag a midpoint
 * to insert a corner, double-click a corner to remove it.
 */
export function VertexEditor({ element, scale, onShapeChange }: VertexEditorProps) {
  const [preview, setPreview] = useState<number[] | null>(null);
  const shape = element.shape;
  if (shape.type !== "polygon" && shape.type !== "polyline") return null;

  const closed = shape.type === "polygon";
  const minVertices = closed ? 3 : 2;
  const px = (n: number) => n / scale;
  const commit = (points: number[]) => {
    setPreview(null);
    onShapeChange(element.id, { ...shape, points });
  };
  const pos = (e: KonvaEventObject<DragEvent>) => ({ x: e.target.x(), y: e.target.y() });

  return (
    <>
      {preview && (
        <Line points={preview} closed={closed} stroke={SELECT_COLOR} strokeWidth={px(1.5)} dash={[px(5), px(4)]} listening={false} />
      )}
      {edgeMidpoints(shape.points, closed).map((m, i) => (
        <Circle
          key={`m${i}-${m.x}-${m.y}`}
          name="site-handle"
          x={m.x}
          y={m.y}
          radius={px(4)}
          fill={SELECT_COLOR}
          opacity={0.55}
          draggable
          onDragMove={(e) => setPreview(insertVertex(shape.points, i, pos(e)))}
          onDragEnd={(e) => commit(insertVertex(shape.points, i, pos(e)))}
        />
      ))}
      {toPoints(shape.points).map((p, i) => (
        <Circle
          key={`v${i}-${p.x}-${p.y}`}
          name="site-handle"
          x={p.x}
          y={p.y}
          radius={px(6)}
          fill="#ffffff"
          stroke={SELECT_COLOR}
          strokeWidth={px(2)}
          draggable
          onDragMove={(e) => setPreview(moveVertex(shape.points, i, pos(e)))}
          onDragEnd={(e) => commit(moveVertex(shape.points, i, pos(e)))}
          onDblClick={(e) => {
            e.cancelBubble = true;
            const next = removeVertex(shape.points, i, minVertices);
            if (next !== shape.points) commit(next);
          }}
        />
      ))}
    </>
  );
}

/** A red cross over an element marked for removal. */
export function RemoveMark({ element, scale }: { element: SiteElement; scale: number }) {
  const b = shapeBounds(element.shape);
  if (!b) return null;
  const common = { stroke: REMOVE_COLOR, strokeWidth: 2 / scale, opacity: 0.8, listening: false } as const;
  return (
    <>
      <Line points={[b.minX, b.minY, b.maxX, b.maxY]} {...common} />
      <Line points={[b.maxX, b.minY, b.minX, b.maxY]} {...common} />
    </>
  );
}

/** The element's name at the centre of its bounds, at a constant screen size. */
export function NameLabel({ element, scale, dark }: { element: SiteElement; scale: number; dark: boolean }) {
  const b = shapeBounds(element.shape);
  if (!b || !element.name) return null;
  const width = 160;
  return (
    <Text
      x={(b.minX + b.maxX) / 2}
      y={(b.minY + b.maxY) / 2}
      scaleX={1 / scale}
      scaleY={1 / scale}
      width={width}
      offsetX={width / 2}
      offsetY={7}
      align="center"
      text={element.name}
      fontSize={12}
      fontStyle="600"
      fontFamily="Inter, system-ui, sans-serif"
      fill={dark ? "#f9fafb" : "#111827"}
      stroke={dark ? "#111827" : "#ffffff"}
      strokeWidth={3}
      fillAfterStrokeEnabled
      wrap="none"
      ellipsis
      listening={false}
    />
  );
}
