import type { DiagramNode, Point } from "./types";

export const diagramSubroutineInset = 20;
export const diagramCylinderDepth = (width: number) =>
  width / (2 * (2.5 + width / 50));

export function diagramPolygon(
  shape: string,
  w: number,
  h: number,
): Point[] | undefined {
  const inset = Math.min(h / 4, w / 3);
  const coordinates = (
    {
      diamond: [
        [w / 2, 0],
        [w, h / 2],
        [w / 2, h],
        [0, h / 2],
      ],
      hexagon: [
        [w * 0.2, 0],
        [w * 0.8, 0],
        [w, h / 2],
        [w * 0.8, h],
        [w * 0.2, h],
        [0, h / 2],
      ],
      lean_right: [
        [inset, 0],
        [w, 0],
        [w - inset, h],
        [0, h],
      ],
      lean_left: [
        [0, 0],
        [w - inset, 0],
        [w, h],
        [inset, h],
      ],
      trapezoid: [
        [inset, 0],
        [w - inset, 0],
        [w, h],
        [0, h],
      ],
      inv_trapezoid: [
        [0, 0],
        [w, 0],
        [w - inset, h],
        [inset, h],
      ],
      odd: [
        [0, 0],
        [w - inset, 0],
        [w, h / 2],
        [w - inset, h],
        [0, h],
        [inset, h / 2],
      ],
    } as Record<string, number[][]>
  )[shape];
  return coordinates?.map(([x, y]) => ({ x, y }));
}

export function roundedDiagramPolygon(points: Point[], radius: number) {
  return (
    points
      .map((p, i) => {
        const before = points[(i + points.length - 1) % points.length],
          after = points[(i + 1) % points.length];
        const first = Math.hypot(before.x - p.x, before.y - p.y),
          second = Math.hypot(after.x - p.x, after.y - p.y);
        const r = Math.min(radius, first / 2, second / 2);
        return `${i ? "L" : "M"}${p.x + ((before.x - p.x) * r) / first} ${p.y + ((before.y - p.y) * r) / first}Q${p.x} ${p.y} ${p.x + ((after.x - p.x) * r) / second} ${p.y + ((after.y - p.y) * r) / second}`;
      })
      .join(" ") + "Z"
  );
}

/** ELK uses node boxes; attach their orthogonal routes to the painted outline. */
export function diagramOutlinePoint(node: DiagramNode, point: Point): Point {
  const x = point.x - node.x,
    y = point.y - node.y,
    w = node.width,
    h = node.height;
  const side = [x, w - x, y, h - y].indexOf(Math.min(x, w - x, y, h - y));
  const horizontal = side < 2;
  let offset: number | undefined;
  const polygon = diagramPolygon(node.shape, w, h);
  if (polygon) {
    const intersections = polygon.flatMap((a, i) => {
      const b = polygon[(i + 1) % polygon.length];
      const start = horizontal ? a.y : a.x,
        end = horizontal ? b.y : b.x,
        value = horizontal ? y : x;
      if (
        start === end ||
        value < Math.min(start, end) ||
        value > Math.max(start, end)
      )
        return [];
      const fraction = (value - start) / (end - start);
      return [
        horizontal
          ? a.x + fraction * (b.x - a.x)
          : a.y + fraction * (b.y - a.y),
      ];
    });
    if (intersections.length)
      offset =
        side === 0 || side === 2
          ? Math.min(...intersections)
          : Math.max(...intersections);
  } else if (["circle", "doublecircle", "ellipse"].includes(node.shape)) {
    const delta = horizontal ? (y - h / 2) / (h / 2) : (x - w / 2) / (w / 2);
    const radius = horizontal ? w / 2 : h / 2;
    offset =
      radius +
      (side === 0 || side === 2 ? -1 : 1) *
        radius *
        Math.sqrt(Math.max(0, 1 - delta * delta));
  } else if (node.shape === "cylinder" && !horizontal) {
    const d = diagramCylinderDepth(w),
      delta = (x - w / 2) / (w / 2);
    offset =
      side === 2
        ? d - d * Math.sqrt(Math.max(0, 1 - delta * delta))
        : h - d + d * Math.sqrt(Math.max(0, 1 - delta * delta));
  }
  return offset === undefined
    ? point
    : horizontal
      ? { x: node.x + offset, y: point.y }
      : { x: point.x, y: node.y + offset };
}
