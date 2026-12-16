import test from "node:test";
import assert from "node:assert/strict";
import { newProject, validateProject } from "../src/core.mjs";
import {
  qualityContext,
  qualitySampleKey,
  buildQualityReport,
} from "../src/quality-core.mjs";
import { fillProposal, applyApprovedFill } from "../src/quality-refinement.mjs";
const layer = (id, type, style = {}) => ({
  id,
  name: id,
  type,
  text: "",
  x: 0,
  y: 0,
  w: 100,
  h: 48,
  style,
});
function fixture() {
  const project = newProject();
  const children = ["one", "two", "three"].map((id, i) =>
    layer(id, "button", { fill: i === 2 ? "#5C4ACF" : "$primary" }),
  );
  project.boards = [
    {
      id: "board",
      name: "Main",
      x: 0,
      y: 0,
      w: 800,
      h: 600,
      bg: "#FFFFFF",
      nodes: [
        {
          ...layer("list", "frame"),
          w: 400,
          h: 100,
          layout: { mode: "flex" },
          children,
        },
      ],
    },
  ];
  project.themes = { night: { primary: "#5c4acf" } };
  assert.deepEqual(validateProject(project), []);
  return project;
}
function sample(p, roots = ["three"]) {
  const context = qualityContext(p, {
    scope: "selection",
    boardId: "board",
    nodeIds: roots,
  });
  const finding = {
    boardId: "board",
    nodeId: "three",
    code: "PEER_TOKEN",
    evidence: {
      condition: "same-flow-control-type-size-text-style",
      differences: [
        {
          field: "fill",
          actual: "#5C4ACF",
          reference: "$primary",
          computed: "rgb(92, 74, 207)",
          referenceComputed: "rgb(92, 74, 207)",
          referenceNodeId: "one",
        },
      ],
    },
  };
  const report = buildQualityReport(
    p,
    context,
    new Map([
      [
        qualitySampleKey(context.boards[0]),
        { width: 800, findings: [finding] },
      ],
    ]),
  );
  return {
    context,
    report,
    proposal: fillProposal(p, report, report.findings[0]),
  };
}
test("one approved literal binding uses set-node and preserves unrelated fields", () => {
  const p = fixture(),
    before = structuredClone(p);
  const { context, report, proposal } = sample(p, ["list"]);
  const next = applyApprovedFill(p, report, context, 0, proposal);
  assert.deepEqual(p, before);
  before.boards[0].nodes[0].children[2].style.fill = "$primary";
  before.updatedAt = next.updatedAt;
  assert.deepEqual(next, before);
  assert.throws(
    () => applyApprovedFill(next, report, context, 0, proposal),
    /过期/,
  );
});
test("stale selection, altered approval and stale design system fail without writes", () => {
  const p = fixture(),
    { context, report, proposal } = sample(p);
  for (const a of [
    null,
    { ...proposal, nodeId: "two" },
    { ...proposal, after: "$danger" },
    { ...proposal, ops: [] },
  ]) {
    assert.throws(() => applyApprovedFill(p, report, context, 0, a), /审批/);
  }
  assert.throws(
    () =>
      applyApprovedFill(
        p,
        report,
        { ...context, nodeIds: ["two"] },
        0,
        proposal,
      ),
    /过期/,
  );
  p.tokens.ink = "#123456";
  const before = structuredClone(p);
  assert.throws(
    () => applyApprovedFill(p, report, context, 0, proposal),
    /过期/,
  );
  assert.deepEqual(p, before);
});
test("no proposal on lock, alternate palette, override, missing witness or partial coverage", () => {
  for (const change of [
    (p, n) => (n.locked = true),
    (p, n) => (n.children[2].locked = true),
    (p) => (p.themes.night.primary = "#111111"),
    (p, n) =>
      (n.children[2].responsive = [{ maxWidth: 390, changes: { w: 44 } }]),
    (p, n) => (n.children[1].style.fill = "$danger"),
    (p, n) =>
      (n.children[0].states = { focus: { style: { fill: "$danger" } } }),
  ]) {
    const p = fixture();
    change(p, p.boards[0].nodes[0]);
    assert.equal(sample(p).proposal, null);
  }
  const p = fixture(),
    { report } = sample(p);
  report.limits.truncated = true;
  assert.equal(fillProposal(p, report, report.findings[0]), null);
  report.limits.truncated = false;
  report.coverage[0].status = "partial";
  assert.equal(fillProposal(p, report, report.findings[0]), null);
});
test("failed final project validation is atomic", () => {
  const p = fixture();
  p.boards[0].bg = "invalid";
  const before = structuredClone(p),
    { context, report, proposal } = sample(p);
  assert.throws(
    () => applyApprovedFill(p, report, context, 0, proposal),
    /Patch rejected/,
  );
  assert.deepEqual(p, before);
});
