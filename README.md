# @atlas-pad/mermaid-flowchart-ops

[English](./README.md) | [简体中文](./README.zh-CN.md)

A pure TypeScript **bidirectional Mermaid flowchart engine** extracted from [AtlasPad](https://atlaspad.ai):

- **Parse & ELK layout**: Compile Mermaid `flowchart` / `graph` source into a structured `DiagramGraph` with node geometry, subgraph hierarchy, and routed edge points.
- **Atomic operations with lossless source rewrite**: Apply `addNode`, `renameNode`, `reshapeNode`, `removeNode`, `addEdge`, `removeEdge`, `direction`, and `spacing` without asking an LLM to regenerate the entire diagram or losing comments and styling.
- **Browser & Node.js**: Zero native bindings required; plug in any custom text measurer via `setDiagramTextMeasurer`.

## Install

```bash
npm install @atlas-pad/mermaid-flowchart-ops
```

In Node.js (outside a browser DOM), also install the optional peer dependencies for Mermaid's DOMPurify sanitizer:

```bash
npm install dompurify jsdom
```

## Quick Start

```ts
import {
  compileDiagram,
  initNodeDom,
  operateDiagram,
} from "@atlas-pad/mermaid-flowchart-ops";

// Only needed in Node.js (safe no-op in browsers)
initNodeDom();

const source = `
flowchart LR
  %% Core request path
  A[Client] --> B[API]
`;

const updated = await operateDiagram(source, [
  { type: "addNode", id: "C", label: "Cache", shape: "cylinder" },
  { type: "addEdge", from: "B", to: "C", label: "Lookup" },
  { type: "renameNode", id: "A", label: "Web App" },
  { type: "direction", value: "TB" },
]);

const graph = await compileDiagram(updated);
console.log(graph.nodes.map((n) => ({ id: n.id, label: n.label, x: n.x, y: n.y })));
```

## Supported Operations

- `{ type: "addNode", id, label, shape?, parent? }`
- `{ type: "renameNode", id, label }`
- `{ type: "reshapeNode", id, shape }`
- `{ type: "removeNode", id }`
- `{ type: "addEdge", from, to, label? }`
- `{ type: "removeEdge", id }`
- `{ type: "direction", value: "LR" | "RL" | "TB" | "BT" }`
- `{ type: "spacing", nodeSpacing, rankSpacing }`

## License

MIT — built by [AtlasPad](https://atlaspad.ai).
