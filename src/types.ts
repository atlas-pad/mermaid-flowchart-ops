import type { DiagramText } from "./text";
export type Point = { x: number; y: number };

function polylinePosition(points: Point[], point: Point): number {
  const lengths = points
    .slice(1)
    .map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (!total) return 0.5;
  let nearest = Infinity,
    position = 0.5,
    distance = 0;
  for (let i = 0; i < lengths.length; i++) {
    const a = points[i],
      b = points[i + 1],
      dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.max(
      0,
      Math.min(
        1,
        ((point.x - a.x) * dx + (point.y - a.y) * dy) / (lengths[i] ** 2 || 1),
      ),
    );
    const separation = Math.hypot(
      point.x - a.x - t * dx,
      point.y - a.y - t * dy,
    );
    if (separation < nearest) {
      nearest = separation;
      position = (distance + t * lengths[i]) / total;
    }
    distance += lengths[i];
  }
  return position;
}

export type Diagram = { title: string; code: string | null; revision: number };
export const diagramIconPackNames = [
  "fa",
  "mdi",
  "ph",
  "logos",
  "devicon",
  "vscode-icons",
];
export type DiagramNode = {
  id: string;
  label: string;
  labelHtml?: string;
  shape: string;
  parent?: string;
  icon?: string;
  iconForm?: string;
  iconPosition?: string;
  iconHeight?: number;
  iconData?: string;
  iconSide?: number;
  textLayout: DiagramText;
  fontWeight?: string;
  fontStyle?: string;
  strokeWidth?: number;
  fillOpacity?: number;
  strokeOpacity?: number;
  strokeDasharray?: string;
  direction?: string;
  headerHeight?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  stroke: string;
  color: string;
};
export type DiagramLabel = DiagramText & {
  x: number;
  y: number;
  color: string;
  background: string;
};
export type DiagramEdge = {
  id: string;
  from: string;
  to: string;
  label: string;
  labelLayout?: DiagramLabel;
  dashed: boolean;
  dashPattern?: string;
  startArrow: "none" | "triangle" | "dot" | "pipe";
  endArrow: "none" | "triangle" | "dot" | "pipe";
  stroke: string;
  strokeWidth: number;
  operator: string;
  points: { x: number; y: number }[];
};
export function diagramEdgeLabelPosition(edge: DiagramEdge) {
  const label = edge.labelLayout;
  return label
    ? polylinePosition(edge.points, {
        x: label.x + label.width / 2,
        y: label.y + label.height / 2,
      })
    : 0.5;
}

export function diagramEdgeAnchor(
  node: DiagramNode,
  point: { x: number; y: number } | undefined,
  fallback: string,
) {
  const sides = {
    left: { x: 0, y: 0.5 },
    right: { x: 1, y: 0.5 },
    top: { x: 0.5, y: 0 },
    bottom: { x: 0.5, y: 1 },
  };
  if (!point)
    return { side: fallback, anchor: sides[fallback as keyof typeof sides] };
  const x = Math.max(0, Math.min(1, (point.x - node.x) / node.width));
  const y = Math.max(0, Math.min(1, (point.y - node.y) / node.height));
  const distances = [
    ["left", x * node.width],
    ["right", (1 - x) * node.width],
    ["top", y * node.height],
    ["bottom", (1 - y) * node.height],
  ] as const;
  const side = [...distances].sort((a, b) => a[1] - b[1])[0][0];
  return {
    side,
    anchor: {
      x,
      y,
    },
  };
}
export type DiagramGraph = {
  notation: string;
  direction: string;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  containers: DiagramNode[];
  width: number;
  height: number;
  diagnostics: string[];
};
export type DiagramOperation =
  | {
      type: "addNode";
      id: string;
      label: string;
      shape?: string;
      parent?: string;
    }
  | { type: "renameNode"; id: string; label: string }
  | { type: "reshapeNode"; id: string; shape: string }
  | { type: "addEdge"; from: string; to: string; label?: string }
  | { type: "direction"; value: "LR" | "RL" | "TB" | "BT" }
  | { type: "spacing"; nodeSpacing: number; rankSpacing: number }
  | { type: "removeNode"; id: string }
  | { type: "removeEdge"; id: string };
export const diagramEsc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
/** Canonical inline content for comparing edits, never Markdown serialization. */
export type DiagramRichLabelNode = { type?: string; text?: string; marks?: { type: string }[]; content?: unknown[] };
export function diagramRichLabel(node: DiagramRichLabelNode): string {
  if (node.type === "text") {
    let text = diagramEsc(node.text);
    for (const mark of node.marks || []) {
      const tag = (
        {
          bold: "b",
          italic: "i",
          underline: "u",
          strike: "s",
          subscript: "sub",
          superscript: "sup",
        } as Record<string, string>
      )[mark.type];
      if (tag) text = `<${tag}>${text}</${tag}>`;
    }
    return text;
  }
  if (node.type === "hardBreak") return "<br/>";
  return (node.content || [])
    .map((child) => diagramRichLabel((child ?? {}) as DiagramRichLabelNode))
    .join(node.type === "doc" ? "<br/>" : "");
}
export function diagramNotation(code: string) {
  const body = code
    .replace(/^---\s*\n[\s\S]*?\n---\s*\n/, "")
    .replace(/^\s*%%[^\n]*\n/g, "")
    .trim();
  if (/^(flowchart|graph)\b/.test(body)) return "flowchart";
  if (/^erDiagram\b/.test(body)) return "entity_relationship";
  if (/^classDiagram\b/.test(body)) return "uml_class";
  if (/^sequenceDiagram\b/.test(body)) return "uml_sequence";
  if (/^stateDiagram(?:-v2)?\b/.test(body)) return "state";
  return body ? "fallback" : "empty";
}
export const diagramShapes = [
  {
    id: "square",
    name: "Process",
    element: "flowchart-process-sharp",
    geo: "rectangle",
  },
  {
    id: "round",
    name: "Process (rounded)",
    element: "flowchart-process",
    geo: "atlas-rounded",
  },
  {
    id: "diamond",
    name: "Decision",
    element: "flowchart-decision",
    geo: "diamond",
  },
  {
    id: "stadium",
    name: "Terminator",
    element: "flowchart-terminator",
    geo: "atlas-rounded",
  },
  {
    id: "subroutine",
    name: "Predefined Process",
    element: "flowchart-predefined-process",
    geo: "diagram-subroutine",
  },
  {
    id: "cylinder",
    name: "Database",
    element: "flowchart-database",
    geo: "diagram-cylinder",
  },
  {
    id: "circle",
    name: "Connector",
    element: "flowchart-connector",
    geo: "ellipse",
  },
  {
    id: "hexagon",
    name: "Preparation",
    element: "flowchart-preparation",
    geo: "hexagon",
  },
  {
    id: "lean_right",
    name: "Data",
    element: "flowchart-data",
    geo: "trapezoid",
  },
] as const;
export function projectionNodeMeta(n: DiagramNode) {
  return JSON.parse(
    JSON.stringify({
      diagramNode: n.id,
      diagramIcon: n.icon || "",
      diagramNodeData: n,
      canvasStyle: {
        fillColor: n.fill,
        strokeColor: n.stroke,
        labelColor: n.color,
        fontSize: n.textLayout.fontSize,
        fontFamily: '"JetBrains Mono", monospace',
        strokeWidth: n.strokeWidth ?? 2,
        fontWeight: n.fontWeight,
        fillOpacity: n.fillOpacity,
        ...(n.shape === "round"
          ? { cornerRadius: 8 }
          : n.shape === "stadium"
            ? { cornerRadius: n.height / 2 }
            : {}),
      },
    }),
  );
}
function diagramLabel(label: string) {
  return label
    .replace(/&/g, "#38;")
    .replace(/"/g, "#34;")
    .replace(/\n/g, "<br/>");
}
export function nodeSource(id: string, label: string, shape = "square") {
  if (!/^[A-Za-z_][\w-]*$/.test(id)) throw Error("Invalid node ID");
  const delimiters: Record<string, [string, string]> = {
    square: ["[", "]"],
    rect: ["[", "]"],
    round: ["(", ")"],
    diamond: ["{", "}"],
    stadium: ["([", "])"],
    circle: ["((", "))"],
    doublecircle: ["(((", ")))"],
    cylinder: ["[(", ")]"],
    subroutine: ["[[", "]]"],
    hexagon: ["{{", "}}"],
    lean_right: ["[/", "/]"],
    lean_left: ["[\\", "\\]"],
    trapezoid: ["[/", "\\]"],
    inv_trapezoid: ["[\\", "/]"],
    odd: [">", "]"],
  };
  const pair = delimiters[shape];
  if (!pair)
    throw Error(`Visual editing is not supported for this shape yet: ${shape}`);
  return `${id}${pair[0]}"${diagramLabel(label)}"${pair[1]}`;
}

/** Locate declarations outside quoted labels/comments; spans preserve unrelated source. */
export function nodeDeclarations(
  code: string,
  id: string,
): { start: number; end: number }[] {
  const found: { start: number; end: number }[] = [];
  const pairs: Record<string, string> = { "[": "]", "(": ")", "{": "}" };
  let quote = "";
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (quote) {
      if (c === quote && code[i - 1] !== "\\") quote = "";
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (code.slice(i, i + 2) === "%%") {
      const end = code.indexOf("\n", i);
      if (end < 0) break;
      i = end;
      continue;
    }
    if (
      code.slice(i, i + id.length) !== id ||
      /[\w-]/.test(code[i - 1] || "") ||
      /[\w-]/.test(code[i + id.length] || "")
    )
      continue;
    let j = i + id.length;
    while (code[j] === " " || code[j] === "\t") j++;
    if (code.slice(j, j + 2) === "@{") j++;
    if (!pairs[code[j]]) continue;
    const stack: string[] = [];
    let q = "";
    for (let k = j; k < code.length; k++) {
      const ch = code[k];
      if (q) {
        if (ch === q && code[k - 1] !== "\\") q = "";
        continue;
      }
      if (ch === '"' || ch === "'") {
        q = ch;
        continue;
      }
      if (pairs[ch]) stack.push(pairs[ch]);
      else if (ch === stack.at(-1)) stack.pop();
      if (!stack.length) {
        found.push({ start: i, end: k + 1 });
        i = k;
        break;
      }
    }
  }
  return found;
}
