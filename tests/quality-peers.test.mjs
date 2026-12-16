import test from "node:test";
import assert from "node:assert/strict";
import { comparePeers } from "../src/quality-peers.mjs";
const instances = () =>
  [0, 1, 2, 3].map((i) => ({
    id: "n" + i,
    type: "instance",
    componentId: "card",
    variantId: "light",
  }));
function inspect(nodes, flow = false, width = 800) {
  const records = nodes.map(({ id }, i) => ({
    nodeId: id,
    rect: { x: [0, 110, 220, 338][i], y: i === 3 ? 4 : 0, w: 100, h: 48 },
    fill: "rgb(92, 74, 207)",
    borderPx: i === 2 ? 2 : 1,
  }));
  const hits = [];
  comparePeers(
    {
      nodes: flow
        ? [{ id: "list", layout: { mode: "flex" }, children: nodes }]
        : nodes,
    },
    flow ? [{ nodeId: "list" }, ...records] : records,
    width,
    (r, code, e) => hits.push([r.nodeId, code, e.differences]),
  );
  return hits;
}
test("single row evidence joins gap and offset with signed CSS deltas", () => {
  const hits = inspect(instances());
  assert.equal(hits.length, 1);
  assert.deepEqual(hits[0].slice(0, 2), ["n3", "PEER_LAYOUT"]);
  assert.deepEqual(
    hits[0][2].map((d) => d.deltaPx),
    [8, 4],
  );
});
test("skip variants, overrides and active breakpoints without bridging missing siblings", () => {
  for (const change of [
    { variantId: "other" },
    { overrides: { root: { text: "x" } } },
    { disabled: true },
    { responsive: [{ maxWidth: 800 }] },
  ]) {
    const nodes = instances();
    Object.assign(nodes[1], change);
    assert.deepEqual(inspect(nodes), []);
    if (change.responsive) assert.equal(inspect(nodes, false, 801).length, 1);
  }
});
test("control peers require flow and a unique exception to repeated token", () => {
  const nodes = instances().map(({ id }, i) => ({
    id,
    type: "button",
    style: { fill: i === 2 ? "#5C4ACF" : "$primary" },
  }));
  assert.deepEqual(inspect(nodes), []);
  assert.deepEqual(
    inspect(nodes, true).map((h) => h[1]),
    ["PEER_TOKEN", "PEER_EDGE"],
  );
  nodes[1].style.fill = "#5C4ACF";
  assert.deepEqual(
    inspect(nodes, true).map((h) => h[1]),
    ["PEER_EDGE"],
  );
  nodes[1].style.fill = "$primary";
  nodes[2].loading = true;
  assert.deepEqual(inspect(nodes, true), []);
});
