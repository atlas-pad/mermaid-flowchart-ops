import test from "node:test";
import assert from "node:assert/strict";
import {
  compileDiagram,
  initNodeDom,
  operateDiagram,
} from "../src/index";

initNodeDom();

void test("compileDiagram parses Mermaid flowchart and computes ELK layout coordinates", async () => {
  const source = [
    "flowchart LR",
    "  A[Client] -->|HTTP| B{Gateway}",
    "  B -->|Route| C[(Database)]",
  ].join("\n");

  const graph = await compileDiagram(source);
  assert.equal(graph.diagnostics.length, 0);
  assert.equal(graph.notation, "flowchart");
  assert.equal(graph.direction, "LR");
  assert.equal(graph.nodes.length, 3);
  assert.equal(graph.edges.length, 2);

  for (const node of graph.nodes) {
    assert.ok(Number.isFinite(node.x) && Number.isFinite(node.y));
    assert.ok(node.width > 0 && node.height > 0);
  }
  for (const edge of graph.edges) {
    assert.ok(edge.points.length >= 2);
  }
});

void test("operateDiagram applies atomic node/edge/direction/spacing edits while preserving comments", async () => {
  const source = [
    "flowchart LR",
    "  %% Keep this architecture comment",
    "  A[Client] --> B[API]",
  ].join("\n");

  const updated = await operateDiagram(source, [
    { type: "addNode", id: "C", label: "Cache", shape: "cylinder" },
    { type: "addEdge", from: "B", to: "C", label: "Lookup" },
    { type: "renameNode", id: "A", label: "Web App" },
    { type: "reshapeNode", id: "B", shape: "stadium" },
    { type: "direction", value: "TB" },
    { type: "spacing", nodeSpacing: 60, rankSpacing: 80 },
  ]);

  assert.match(updated, /%% Keep this architecture comment/);
  assert.match(updated, /flowchart TB/);
  assert.match(updated, /nodeSpacing: 60/);
  assert.match(updated, /rankSpacing: 80/);

  const graph = await compileDiagram(updated);
  assert.equal(graph.diagnostics.length, 0);
  assert.equal(graph.direction, "TB");
  assert.equal(graph.nodes.find((n) => n.id === "A")?.label, "Web App");
  assert.equal(graph.nodes.find((n) => n.id === "B")?.shape, "stadium");
  assert.equal(graph.nodes.find((n) => n.id === "C")?.shape, "cylinder");
  assert.ok(graph.edges.some((e) => e.from === "B" && e.to === "C" && e.label === "Lookup"));
});

void test("operateDiagram removes nodes and edges cleanly and rejects invalid edits", async () => {
  const source = [
    "flowchart LR",
    "  A[Start] --> B[Step]",
    "  B --> C[Done]",
  ].join("\n");

  const afterRemove = await operateDiagram(source, [
    { type: "removeNode", id: "B" },
  ]);
  const graph = await compileDiagram(afterRemove);
  assert.equal(graph.diagnostics.length, 0);
  assert.equal(graph.nodes.some((n) => n.id === "B"), false);
  assert.equal(graph.edges.length, 0);

  await assert.rejects(
    () =>
      operateDiagram(source, [
        { type: "addEdge", from: "A", to: "MISSING" },
      ]),
    /Edge endpoint not found/,
  );
});
