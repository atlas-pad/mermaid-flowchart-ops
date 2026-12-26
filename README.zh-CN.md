# @atlas-pad/mermaid-flowchart-ops

[English](./README.md) | [简体中文](./README.zh-CN.md)

从 [AtlasPad](https://atlaspad.ai) 抽离的纯 TypeScript **双向 Mermaid 流程图引擎**：

- **解析与 ELK 布局**：将 Mermaid `flowchart` / `graph` 源码编译为带节点坐标、子图层级与边路径点的结构化 `DiagramGraph`。
- **原子操作与无损源码回写**：支持 `addNode`、`renameNode`、`reshapeNode`、`removeNode`、`addEdge`、`removeEdge`、`direction`、`spacing`，避免让 LLM 每次重写整段 Mermaid 导致改坏语法或丢失注释与样式。
- **浏览器与 Node.js 双端可用**：零原生编译依赖，可通过 `setDiagramTextMeasurer` 接入自定义字体测量。

## 安装

```bash
npm install @atlas-pad/mermaid-flowchart-ops
```

在 Node.js 环境（无浏览器 DOM）下，补充安装可选 peer 依赖以供 Mermaid 的 DOMPurify 清洗使用：

```bash
npm install dompurify jsdom
```

## 1 分钟上手

```ts
import {
  compileDiagram,
  initNodeDom,
  operateDiagram,
} from "@atlas-pad/mermaid-flowchart-ops";

// 仅 Node.js 环境需要（浏览器中自动 no-op）
initNodeDom();

const source = `
flowchart LR
  %% 核心请求链路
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

## 支持的原子操作

- `{ type: "addNode", id, label, shape?, parent? }`
- `{ type: "renameNode", id, label }`
- `{ type: "reshapeNode", id, shape }`
- `{ type: "removeNode", id }`
- `{ type: "addEdge", from, to, label? }`
- `{ type: "removeEdge", id }`
- `{ type: "direction", value: "LR" | "RL" | "TB" | "BT" }`
- `{ type: "spacing", nodeSpacing, rankSpacing }`

## 协议

MIT — 由 [AtlasPad](https://atlaspad.ai) 维护。
