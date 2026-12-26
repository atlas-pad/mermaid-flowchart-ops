import type { ElkExtendedEdge, ElkNode } from "elkjs/lib/elk.bundled.js";
import type { DiagramGraph, DiagramOperation } from "./types";
import { diagramNotation, nodeDeclarations, nodeSource } from "./types";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { layoutFlowchart } from "./layout";
import {
  measureDiagramText,
  loadDiagramFonts,
  diagramLabelFont,
} from "./text";
import { layoutDiagramNode } from "./node-layout";
import { diagramIcon } from "./icons";
import { diagramTextRuns } from "./rich-text";
import { diagramOutlinePoint } from "./geometry";

type Mermaid = typeof import("mermaid").default;

interface MermaidVertex {
  id: string;
  text?: string;
  type?: string;
  icon?: string;
  form?: string;
  pos?: string;
  assetHeight?: number;
  classes?: string[];
  styles?: string[];
}

interface MermaidEdge {
  id?: string;
  start: string;
  end: string;
  text?: string;
  type?: string;
  stroke?: string;
  style?: string[];
}

interface MermaidSubGraph {
  id: string;
  title: string;
  dir?: string;
  nodes: string[];
}

interface MermaidClassDef {
  styles?: string[];
}

interface FlowchartDb {
  getVertices(): Map<string, MermaidVertex>;
  getEdges(): MermaidEdge[] & { defaultStyle?: string[] };
  getSubGraphs(): MermaidSubGraph[];
  getClasses(): Map<string, MermaidClassDef>;
  getDirection(): string;
}

type LayoutEdge = ElkExtendedEdge & { container?: string };

let mermaidPromise: Promise<Mermaid> | undefined;
let queue: Promise<unknown> = Promise.resolve();
export function withMermaid<T>(fn: (mermaid: Mermaid) => Promise<T>): Promise<T> {
  const task = queue.then(async () => {
    mermaidPromise ||= import("mermaid").then(({ default: m }) => {
      m.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "base",
        themeVariables: {
          primaryColor: "#ffffff",
          primaryBorderColor: "#1a1a1a",
          primaryTextColor: "#1a1a1a",
          lineColor: "#333333",
          secondaryColor: "#ffffff",
          tertiaryColor: "#ffffff",
        },
        maxTextSize: 1_048_576,
        maxEdges: 2000,
        flowchart: { htmlLabels: false },
        fontFamily: diagramLabelFont,
      });
      return m;
    });
    return fn(await mermaidPromise);
  });
  queue = task.catch(() => {});
  return task;
}
const plain = (s: string) =>
  diagramTextRuns(
    String(s || "")
      .replace(/#34;/g, '"')
      .replace(/#38;/g, "&"),
  )
    .map((r) => r.text)
    .join("");
const style = (items: string[]) =>
  Object.fromEntries(
    items
      .flatMap((s) => s.split(","))
      .map((s) => {
        const i = s.indexOf(":");
        return [s.slice(0, i).trim(), s.slice(i + 1).trim()];
      }),
  );
const settings = (source: string) => {
  const front = source.match(/^---\s*\n([\s\S]*?)\n---\s*\n/);
  return front ? parseYaml(front[1], { maxAliasCount: 20 }) || {} : {};
};
const numericStyle = (
  value: string | undefined,
  fallback: number,
  maximum: number,
) => {
  const parsed = parseFloat(value || "");
  return Number.isFinite(parsed)
    ? Math.min(maximum, Math.max(0, parsed))
    : fallback;
};
export async function compileDiagram(source: string): Promise<DiagramGraph> {
  const notation = diagramNotation(source);
  const graph: DiagramGraph = {
    notation,
    direction: "LR",
    nodes: [],
    edges: [],
    containers: [],
    width: 1600,
    height: 900,
    diagnostics: [],
  };
  if (!source.trim()) return graph;
  try {
    await loadDiagramFonts();
    if (source.length > 1_048_576) throw Error("Diagram source exceeds 1 MiB");
    const snapshot = await withMermaid(async (m) => {
      const d = await m.mermaidAPI.getDiagramFromText(source);
      if (notation !== "flowchart") return null;
      const db = d.db as unknown as FlowchartDb;
      return {
        vertices: structuredClone([...db.getVertices().values()]),
        edges: structuredClone(db.getEdges()),
        edgeDefaults: structuredClone(db.getEdges().defaultStyle || []),
        groups: structuredClone(db.getSubGraphs()),
        classes: structuredClone(db.getClasses()),
        direction: db.getDirection(),
      };
    });
    if (!snapshot) return graph;
    graph.direction = snapshot.direction || "TB";
    const groupIds = new Set(snapshot.groups.map((g) => g.id));
    if (
      snapshot.vertices.filter((v) => !groupIds.has(v.id)).length +
        snapshot.groups.length >
        1000 ||
      snapshot.edges.length > 2000
    )
      throw Error(
        "Diagram limit: 1000 nodes and containers combined, and 2000 edges",
      );
    const parents = new Map<string, string>();
    for (const g of snapshot.groups)
      for (const id of g.nodes) if (!parents.has(id)) parents.set(id, g.id);
    const config = settings(source)?.config?.flowchart || {};
    const uniform = config.shapeSize !== "variable";
    const wrap = uniform || config.textWrap !== false;
    const nodeStyles = (v?: MermaidVertex) =>
      style([
        ...(snapshot.classes.get("default")?.styles || []),
        ...(v?.classes || []).flatMap(
          (c: string) => snapshot.classes.get(c)?.styles || [],
        ),
        ...(v?.styles || []),
      ]);
    const styleFields = (css: Record<string, string>) => ({
      fontWeight: css["font-weight"] || "normal",
      fontStyle: css["font-style"] || "normal",
      strokeWidth: numericStyle(css["stroke-width"], 2, 24),
      fillOpacity: numericStyle(css["fill-opacity"], 1, 1),
      strokeOpacity: numericStyle(css["stroke-opacity"], 1, 1),
      strokeDasharray: css["stroke-dasharray"],
    });
    for (const v of snapshot.vertices) {
      if (groupIds.has(v.id)) continue;
      const css = nodeStyles(v);
      const label = plain(v.text || v.id);
      const fontSize = Math.min(
        288,
        Math.max(1, parseFloat(css["font-size"]) || 14),
      );
      const iconHeight =
        Number.isFinite(v.assetHeight) && v.assetHeight! > 0
          ? v.assetHeight!
          : 48;
      const iconSide =
        iconHeight / (1 - 2 * (v.form === "circle" ? 0.15 : v.form ? 0.12 : 0));
      const iconText = v.icon
        ? measureDiagramText(label, fontSize, 200, 0)
        : undefined;
      const size = iconText
        ? {
            width: Math.max(iconSide, iconText.width),
            height: iconSide + (label ? 8 + iconText.height : 0),
            textLayout: iconText,
          }
        : layoutDiagramNode(label, v.type || "square", fontSize, uniform, wrap);
      graph.nodes.push({
        id: v.id,
        label,
        labelHtml: String(v.text || v.id)
          .replace(/#34;/g, '"')
          .replace(/#38;/g, "&"),
        shape: v.type || "square",
        icon: v.icon,
        iconForm: v.form,
        iconPosition: v.pos,
        ...(v.icon
          ? {
              iconSide,
              iconHeight,
              iconData: await diagramIcon(v.icon).catch(() => undefined),
            }
          : {}),
        parent: parents.get(v.id),
        x: 0,
        y: 0,
        ...size,
        ...styleFields(css),
        fill: css.fill || "#ffffff",
        stroke: css.stroke || "#1a1a1a",
        color: css.color || "#1a1a1a",
      });
    }
    graph.containers = snapshot.groups.map((g) => {
      const css = nodeStyles(snapshot.vertices.find((v) => v.id === g.id));
      const fontSize = Math.min(
        288,
        Math.max(1, parseFloat(css["font-size"]) || 14),
      );
      return {
        id: g.id,
        label: plain(g.title),
        shape: "container",
        direction: g.dir,
        textLayout: measureDiagramText(plain(g.title), fontSize, 200, 0),
        parent: parents.get(g.id),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        fill: css.fill || "#a0c4fb",
        stroke: css.stroke || "#1a1a1a",
        color: css.color || "#1a1a1a",
        ...styleFields(css),
      };
    });
    const depth = (id: string): number =>
      parents.has(id) ? 1 + depth(parents.get(id)!) : 0;
    graph.containers.sort((a, b) => depth(a.id) - depth(b.id));
    graph.edges = snapshot.edges.map((e, i) => {
      const css = style([...(snapshot.edgeDefaults || []), ...(e.style || [])]);
      const head = e.type?.includes("circle")
        ? "dot"
        : e.type?.includes("cross")
          ? "pipe"
          : "triangle";
      const left = e.type?.startsWith("double_")
        ? head === "triangle"
          ? "<"
          : head === "dot"
            ? "o"
            : "x"
        : "";
      const right =
        e.type === "arrow_open"
          ? ""
          : head === "triangle"
            ? ">"
            : head === "dot"
              ? "o"
              : "x";
      const shaft =
        e.stroke === "dotted"
          ? "-.-"
          : e.stroke === "thick"
            ? left || right
              ? "=="
              : "==="
            : left || right
              ? "--"
              : "---";
      const label = plain(e.text || "").trim();
      return {
        id: e.id || `edge-${i}`,
        from: e.start,
        to: e.end,
        label,
        ...(label
          ? {
              labelLayout: {
                ...measureDiagramText(
                  label,
                  Math.min(
                    288,
                    Math.max(1, parseFloat(css["font-size"]) || 14),
                  ),
                ),
                x: 0,
                y: 0,
                color: css.color || "#1a1a1a",
                background: "#ffffff",
              },
            }
          : {}),
        dashed: css["stroke-dasharray"]
          ? css["stroke-dasharray"] !== "none"
          : e.stroke === "dotted",
        ...(css["stroke-dasharray"] && css["stroke-dasharray"] !== "none"
          ? { dashPattern: css["stroke-dasharray"] }
          : {}),
        startArrow: e.type?.startsWith("double_") ? head : "none",
        endArrow: e.type === "arrow_open" ? "none" : head,
        stroke: css.stroke || "#333333",
        strokeWidth: numericStyle(
          css["stroke-width"],
          e.stroke === "invisible" ? 0 : e.stroke === "thick" ? 4 : 2,
          24,
        ),
        operator: e.stroke === "invisible" ? "~~~" : left + shaft + right,
        points: [],
      };
    });
    const nodeSpace = Math.min(
      500,
      Math.max(10, Number(config.nodeSpacing) || 40),
    );
    const rankSpace = Math.min(
      500,
      Math.max(10, Number(config.rankSpacing) || 50),
    );
    const all = [...graph.nodes, ...graph.containers];
    const result = await layoutFlowchart(graph, nodeSpace, rankSpace);
    const visitNodes = (node: ElkNode, ox = 0, oy = 0) => {
      const x = ox + (node.x || 0),
        y = oy + (node.y || 0);
      const n = all.find((n) => n.id === node.id);
      if (n) {
        Object.assign(n, { x, y, width: node.width, height: node.height });
        if (n.icon) {
          const width = Math.max(n.iconSide!, n.textLayout.width);
          Object.assign(n, {
            x: x - (width - n.iconSide!) / 2,
            y:
              y -
              (n.iconPosition === "t" && n.label ? n.textLayout.height + 8 : 0),
            width,
            height: n.iconSide! + (n.label ? n.textLayout.height + 8 : 0),
          });
        }
        if (n.shape === "container") {
          n.textLayout = measureDiagramText(
            n.label,
            n.textLayout.fontSize,
            Math.max(1, n.width - 32),
            0,
          );
          n.headerHeight = n.textLayout.height + 32;
        }
      }
      for (const child of node.children || []) visitNodes(child, x, y);
    };
    visitNodes(result);
    const visitEdges = (node: ElkNode, ox = 0, oy = 0) => {
      const x = ox + (node.x || 0),
        y = oy + (node.y || 0);
      for (const edge of (node.edges || []) as LayoutEdge[]) {
        const e = graph.edges.find((e) => e.id === edge.id);
        const section = edge.sections?.[0];
        const container = all.find((n) => n.id === edge.container);
        const offset = { x: container?.x ?? x, y: container?.y ?? y };
        if (e && section)
          e.points = [
            section.startPoint,
            ...(section.bendPoints || []),
            section.endPoint,
          ].map((p) => ({
            x: p.x + offset.x,
            y: p.y + offset.y,
          }));
        if (e?.labelLayout) {
          const label = edge.labels?.[0];
          if (label?.x === undefined || label?.y === undefined)
            throw Error(`Layout did not position the label for edge ${e.id}`);
          e.labelLayout.x = label.x + offset.x;
          e.labelLayout.y = label.y + offset.y;
          e.labelLayout.background = "#ffffff";
        }
      }
      for (const child of node.children || []) visitEdges(child, x, y);
    };
    visitEdges(result);
    for (const edge of graph.edges) {
      const from = all.find((n) => n.id === edge.from),
        to = all.find((n) => n.id === edge.to);
      if (from && to && edge.points.length >= 2) {
        edge.points[0] = diagramOutlinePoint(from, edge.points[0]);
        edge.points[edge.points.length - 1] = diagramOutlinePoint(
          to,
          edge.points.at(-1)!,
        );
      }
    }
    graph.width = result.width || 400;
    graph.height = result.height || 240;
  } catch (e: unknown) {
    const message =
      e instanceof Error
        ? e.message
        : e && typeof e === "object" && "message" in e
          ? (e as { message: unknown }).message
          : e;
    graph.diagnostics = [String(message || e).slice(0, 2000)];
  }
  return graph;
}

export async function operateDiagram(
  source: string,
  operations: DiagramOperation[],
): Promise<string> {
  if (!Array.isArray(operations) || operations.length > 100)
    throw Error("Invalid number of diagram operations");
  let code = source;
  for (const op of operations) {
    const graph = await compileDiagram(code);
    if (graph.notation !== "flowchart" || graph.diagnostics.length)
      throw Error("This diagram can currently only be edited through source");
    const node =
      "id" in op ? graph.nodes.find((n) => n.id === op.id) : undefined;
    if (op.type === "addNode") {
      if (
        graph.nodes.some((n) => n.id === op.id) ||
        graph.containers.some((n) => n.id === op.id)
      )
        throw Error("Node ID already exists");
      if (op.parent)
        throw Error("Place the new node inside a subgraph in the source");
      code += `\n  ${nodeSource(op.id, op.label, op.shape)}\n`;
    } else if (op.type === "renameNode" || op.type === "reshapeNode") {
      if (!node) throw Error("Node not found");
      const spans = nodeDeclarations(code, op.id);
      if (node.icon)
        throw Error("Edit icon nodes through source to preserve icon metadata");
      const replacement = nodeSource(
        op.id,
        op.type === "renameNode" ? op.label : node.labelHtml || node.label,
        op.type === "reshapeNode" ? op.shape : node.shape,
      );
      if (!spans.length) code += `\n${replacement}\n`;
      else
        for (const s of spans.reverse())
          code = code.slice(0, s.start) + replacement + code.slice(s.end);
    } else if (op.type === "addEdge") {
      if (
        !graph.nodes.some((n) => n.id === op.from) ||
        !graph.nodes.some((n) => n.id === op.to)
      )
        throw Error("Edge endpoint not found");
      const label = op.label
        ? `|"${op.label.replace(/"/g, "#34;").replace(/\|/g, "#124;")}"|`
        : "";
      code += `\n  ${op.from} -->${label} ${op.to}\n`;
    } else if (op.type === "direction") {
      if (!["LR", "RL", "TB", "BT"].includes(op.value))
        throw Error("Invalid direction");
      code = code.replace(
        /(^|\n)(\s*(?:flowchart|graph)\s+)(LR|RL|TB|TD|BT)\b/,
        `$1$2${op.value}`,
      );
    } else if (op.type === "spacing") {
      for (const value of [op.nodeSpacing, op.rankSpacing])
        if (!Number.isFinite(value) || value < 10 || value > 500)
          throw Error("Spacing must be between 10 and 500");
      const config = settings(code);
      config.config ||= {};
      config.config.flowchart ||= {};
      Object.assign(config.config.flowchart, {
        nodeSpacing: op.nodeSpacing,
        rankSpacing: op.rankSpacing,
      });
      code =
        `---\n${stringifyYaml(config)}---\n` +
        code.replace(/^---\s*\n[\s\S]*?\n---\s*\n/, "");
    } else if (op.type === "removeNode" || op.type === "removeEdge") {
      const target =
        op.type === "removeEdge"
          ? graph.edges.find((e) => e.id === op.id)
          : undefined;
      if (
        (op.type === "removeEdge" && !target) ||
        (op.type === "removeNode" && !node)
      )
        throw Error("Target not found");
      code = await removeEntities(
        code,
        graph,
        op.type === "removeNode" ? op.id : undefined,
        target,
      );
    } else throw Error("Unsupported diagram operation");
    const next = await compileDiagram(code);
    if (next.diagnostics.length) throw Error(next.diagnostics[0]);
  }
  return code;
}

/** Rewrite only the affected ordinary flow statement; retain every other source span. */
async function removeEntities(
  code: string,
  graph: DiagramGraph,
  nodeId?: string,
  target?: DiagramGraph["edges"][number],
) {
  if (/^\s*linkStyle\b/m.test(code))
    throw Error(
      "linkStyle uses positional indices; delete through source and update the indices",
    );
  const spans: { start: number; end: number }[] = [];
  let start = 0,
    quote = "",
    depth = 0,
    front = false;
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
    if ("[({".includes(c)) depth++;
    if ("])}".includes(c)) depth = Math.max(0, depth - 1);
    if ((c === "\n" || c === ";") && depth === 0) {
      spans.push({ start, end: i });
      start = i + 1;
    }
  }
  spans.push({ start, end: code.length });
  const patches: { start: number; end: number; text: string }[] = [];
  let targetSeen = 0,
    targetRemoved = false;
  const targetOccurrence = target
    ? graph.edges
        .filter((e) => e.from === target.from && e.to === target.to)
        .findIndex((e) => e.id === target.id)
    : 0;
  for (const span of spans) {
    const raw = code.slice(span.start, span.end),
      trim = raw.trim();
    if (trim === "---") {
      front = !front;
      continue;
    }
    if (
      front ||
      !trim ||
      /^(%%|flowchart\b|graph\b|subgraph\b|end\b|direction\b|classDef\b)/.test(
        trim,
      )
    )
      continue;
    if (/^(class|style|click)\b/.test(trim)) {
      if (nodeId) {
        const escId = nodeId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp(`^(style|click)\\s+${escId}\\s`).test(trim))
          patches.push({ ...span, text: "" });
        if (trim.startsWith("class ")) {
          const m = trim.match(/^class\s+(\S+)\s+(.+)$/);
          if (m && m[1].split(",").includes(nodeId)) {
            const ids = m[1].split(",").filter((id) => id !== nodeId);
            patches.push({
              ...span,
              text: ids.length ? `class ${ids.join(",")} ${m[2]}` : "",
            });
          }
        }
      }
      continue;
    }
    const local = await compileDiagram(`flowchart LR\n${trim}`);
    if (local.diagnostics.length) {
      if (nodeId && nodeDeclarations(raw, nodeId).length)
        throw Error(
          "This node contains complex statements; delete it through source",
        );
      continue;
    }
    let affected = false;
    const keep = local.edges.filter((e) => {
      if (nodeId && (e.from === nodeId || e.to === nodeId)) {
        affected = true;
        return false;
      }
      if (target && e.from === target.from && e.to === target.to) {
        if (targetSeen++ === targetOccurrence) {
          affected = true;
          targetRemoved = true;
          return false;
        }
      }
      return true;
    });
    if (nodeId && local.nodes.some((n) => n.id === nodeId)) affected = true;
    if (!affected) continue;
    if (/<--|--x|--o|<\.\.|@/.test(trim))
      throw Error(
        "This statement has extended edge or node metadata; delete it through source",
      );
    const declarations = local.nodes
      .filter((n) => n.id !== nodeId)
      .map((n) => {
        const found = nodeDeclarations(raw, n.id)[0];
        if (!found) return n.id;
        const suffix = raw.slice(found.end).match(/^:::[\w-]+/)?.[0] || "";
        return raw.slice(found.start, found.end) + suffix;
      });
    const relations = keep.map(
      (e) =>
        `${e.from} ${e.operator}${e.label ? `|"${e.label.replace(/"/g, "#34;")}"|` : ""} ${e.to}`,
    );
    patches.push({
      ...span,
      text: [...declarations, ...relations].join("\n  "),
    });
  }
  if (target && !targetRemoved)
    throw Error("Cannot safely locate edge source; edit it in Code");
  for (const patch of patches.reverse())
    code = code.slice(0, patch.start) + patch.text + code.slice(patch.end);
  const after = await compileDiagram(code);
  if (
    after.diagnostics.length ||
    (nodeId && after.nodes.some((n) => n.id === nodeId))
  )
    throw Error("Cannot validate references after deletion; edit in Code");
  return code;
}
