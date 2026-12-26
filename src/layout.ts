import ELK, {
  type ElkNode,
  type ElkExtendedEdge,
} from "elkjs/lib/elk.bundled.js";
import type { DiagramGraph } from "./types";
import { measureDiagramText } from "./text";

export async function layoutFlowchart(
  graph: DiagramGraph,
  nodeSpace: number,
  rankSpace: number,
) {
  const all = [...graph.containers, ...graph.nodes];
  const byId = new Map(all.map((n) => [n.id, n]));
  const ancestors = (id: string) => {
    const result: string[] = [];
    for (
      let parent = byId.get(id)?.parent;
      parent;
      parent = byId.get(parent)?.parent
    )
      result.push(parent);
    return result;
  };
  const owner = (from: string, to: string) =>
    ancestors(from).find((id) => ancestors(to).includes(id));
  const elkEdges = (parent?: string): ElkExtendedEdge[] =>
    graph.edges
      .filter((e) => owner(e.from, e.to) === parent)
      .map((e) => ({
        id: e.id,
        sources: [e.from],
        targets: [e.to],
        labels: e.labelLayout
          ? [
              {
                text: e.label,
                width: e.labelLayout.width,
                height: e.labelLayout.height,
                layoutOptions: {
                  "edgeLabels.inline": "true",
                  "edgeLabels.placement": "CENTER",
                },
              },
            ]
          : [],
      }));
  const direction = (value: string) =>
    ({ LR: "RIGHT", RL: "LEFT", BT: "UP" })[value] || "DOWN";
  const base = {
    "elk.algorithm": "layered",
    "elk.edgeRouting": "ORTHOGONAL",
    "elk.spacing.baseValue": "40",
    "elk.separateConnectedComponents": "false",
    "elk.layered.unnecessaryBendpoints": "true",
    "elk.layered.nodePlacement.strategy": "NETWORK_SIMPLEX",
    "elk.layered.cycleBreaking.strategy": "DEPTH_FIRST",
    "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
    "elk.layered.mergeHierarchyEdges": "true",
    "elk.spacing.labelNode": "8",
    "elk.spacing.nodeNode": String(nodeSpace),
    "elk.layered.spacing.nodeNodeBetweenLayers": String(rankSpace),
  };
  const inputContainers = new Map<string, ElkNode>();
  const extracted = new Set<string>();
  const tree = (parent?: string, inherited = graph.direction): ElkNode[] =>
    all
      .filter((n) => n.parent === parent)
      .map((n) => {
        if (n.shape !== "container")
          return n.icon
            ? {
                id: n.id,
                width: n.iconSide,
                height: n.iconSide,
                labels: n.label
                  ? [
                      {
                        text: n.label,
                        width: n.textLayout.width,
                        height: n.textLayout.height,
                      },
                    ]
                  : [],
                layoutOptions: {
                  "elk.nodeLabels.placement": `OUTSIDE H_CENTER ${n.iconPosition === "t" ? "V_TOP" : "V_BOTTOM"}`,
                  "elk.spacing.labelNode": "8",
                },
              }
            : { id: n.id, width: n.width, height: n.height };
        const inside = (id: string) =>
          id === n.id || ancestors(id).includes(n.id);
        const closed =
          all.some((child) => child.parent === n.id) &&
          graph.edges.every((e) => inside(e.from) === inside(e.to));
        if (
          closed &&
          graph.edges.some(
            (e) =>
              owner(e.from, e.to) === n.id &&
              byId.get(e.from)?.parent !== byId.get(e.to)?.parent,
          )
        )
          extracted.add(n.id);
        n.direction = closed
          ? n.direction || (["TB", "TD"].includes(inherited) ? "LR" : "TB")
          : inherited;
        const top = n.label ? 56 + n.textLayout.height : 16;
        const children = tree(n.id, n.direction);
        const result: ElkNode = {
          id: n.id,
          children,
          edges: elkEdges(n.id),
          layoutOptions: {
            ...base,
            "elk.direction": direction(n.direction),
            "elk.spacing.baseValue": "30",
            "elk.hierarchyHandling": closed
              ? "SEPARATE_CHILDREN"
              : "INCLUDE_CHILDREN",
            "elk.nodeSize.constraints": "MINIMUM_SIZE",
            "elk.padding": `[top=${top},left=16,bottom=16,right=16]`,
            ...(!children.length
              ? { "elk.nodeSize.minimum": `(200,${top + 136})` }
              : {}),
          },
        };
        if (!closed)
          for (const key of [
            "elk.layered.unnecessaryBendpoints",
            "elk.edgeRouting",
            "elk.layered.nodePlacement.strategy",
            "elk.layered.cycleBreaking.strategy",
            "elk.layered.considerModelOrder.strategy",
            "elk.layered.mergeHierarchyEdges",
            "elk.separateConnectedComponents",
          ])
            delete result.layoutOptions![key];
        inputContainers.set(n.id, result);
        return result;
      });
  const root: ElkNode = {
    id: "root",
    children: tree(),
    edges: elkEdges(),
    layoutOptions: {
      ...base,
      "elk.direction": direction(graph.direction),
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.padding": "[top=40,left=40,bottom=40,right=40]",
    },
  };
  const elk = new ELK();
  const collapsed = new Map<string, ElkNode>();
  async function layoutWithTitles(input: ElkNode) {
    let result = await elk.layout(input);
    // A long title needs extra side space even when its children are narrow.
    for (let attempt = 0; attempt < 4; attempt++) {
      let changed = false;
      const inflate = (node: ElkNode) => {
        const original = inputContainers.get(node.id),
          n = byId.get(node.id);
        if (original && n?.label && !collapsed.has(node.id)) {
          const previous = Number(
            /left=(\d+)/.exec(original.layoutOptions!["elk.padding"])?.[1] ||
              16,
          );
          const naturalWidth = (node.width || 0) - 2 * (previous - 16);
          const side =
            16 +
            Math.max(
              0,
              Math.ceil((n.textLayout.width + 32 - naturalWidth) / 2),
            );
          const title = measureDiagramText(
            n.label,
            n.textLayout.fontSize,
            Math.max(1, naturalWidth + 2 * (side - 16) - 32),
            0,
          );
          const padding = `[top=${56 + title.height},left=${side},bottom=16,right=${side}]`;
          if (original.layoutOptions!["elk.padding"] !== padding) {
            original.layoutOptions!["elk.padding"] = padding;
            changed = true;
          }
        }
        node.children?.forEach(inflate);
      };
      inflate(result);
      if (!changed) break;
      result = await elk.layout(input);
    }
    return result;
  }
  // ELK cannot honor a separate child direction with cross-level edges.
  // Lay out that closed subtree as a root, then place its measured box.
  async function collapse(node: ElkNode) {
    for (let i = 0; i < (node.children?.length || 0); i++) {
      const child = node.children![i];
      await collapse(child);
      if (!extracted.has(child.id)) continue;
      child.layoutOptions!["elk.hierarchyHandling"] = "INCLUDE_CHILDREN";
      const result = await layoutWithTitles(child);
      collapsed.set(child.id, result);
      node.children![i] = {
        id: child.id,
        width: result.width,
        height: result.height,
      };
    }
  }
  await collapse(root);
  const result = await layoutWithTitles(root);
  function restore(node: ElkNode) {
    node.children = node.children?.map((child) => {
      const subtree = collapsed.get(child.id);
      const restored = subtree ? { ...subtree, x: child.x, y: child.y } : child;
      restore(restored);
      return restored;
    });
  }
  restore(result);
  return result;
}
