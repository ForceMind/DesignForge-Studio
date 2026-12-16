import assert from "node:assert/strict";
import test from "node:test";
import {
  buildQualityReport,
  assertQualityReport,
  localContrastEvidence,
  nestedRadiusEvidence,
  qualityContext,
  qualitySampleKey,
  qualityReportIsCurrent,
} from "../src/quality-core.mjs";
const project = {
  activeTheme: "day",
  boards: [
    {
      id: "board",
      w: 800,
      nodes: [
        { id: "frame", children: [{ id: "child" }] },
        { id: "instance" },
        { id: "other" },
      ],
    },
    { id: "second", w: 390, nodes: [] },
  ],
};
const shape = (rect, radius, border = 0) => ({
  rect,
  radius,
  border,
  container: true,
  painted: true,
});

test("concentric radius advice accounts for border and skips matching, asymmetric and unpainted shapes", () => {
  const outer = shape({ x: 0, y: 0, w: 120, h: 100 }, 22, 2);
  const inner = shape({ x: 8, y: 8, w: 104, h: 84 }, 22);
  assert.deepEqual(nestedRadiusEvidence(outer, inner), {
    outerRadiusPx: 22,
    innerRadiusPx: 22,
    parentBorderPx: 2,
    insetFromOuterEdgePx: 8,
    gapFromInnerBorderPx: 6,
    suggestedRadiusPx: 14,
  });
  assert.equal(nestedRadiusEvidence(outer, { ...inner, radius: 14 }), null);
  assert.equal(
    nestedRadiusEvidence(outer, { ...inner, rect: { ...inner.rect, x: 6 } }),
    null,
  );
  assert.equal(nestedRadiusEvidence(outer, { ...inner, painted: false }), null);
  assert.equal(nestedRadiusEvidence(outer, { ...inner, border: NaN }), null);
  assert.equal(nestedRadiusEvidence({ ...outer, radius: 50 }, inner), null);
});
test("opaque button colors report a ratio while unknown alpha and translucent ancestors remain unverified", () => {
  const pair = {
    color: "rgb(153, 153, 153)",
    background: "rgb(255, 255, 255)",
    fontSize: 16,
    fontWeight: 400,
    opaqueChain: true,
  };
  assert.equal(localContrastEvidence(pair).ratio, 2.85);
  assert.equal(
    localContrastEvidence({ ...pair, fontSize: 20, fontWeight: 700 }).reference,
    3,
  );
  assert.equal(localContrastEvidence({ ...pair, color: "rgb(0, 0, 0)" }), null);
  assert.equal(
    localContrastEvidence({ ...pair, color: "rgba(0, 0, 0, 0.5)" }),
    null,
  );
  assert.equal(localContrastEvidence({ ...pair, opaqueChain: false }), null);
});
test("quality report records a stable version and provenance, rejects stale view or source hash, and does not write project", () => {
  const initial = JSON.stringify(project),
    options = {
      scope: "selection",
      boardId: "board",
      nodeIds: ["frame"],
      widthFor: () => 768,
      stateFor: () => ({ nodeId: "child", state: "focus" }),
      locale: "zh-CN",
      expansion: true,
    };
  const context = qualityContext(project, options);
  const item = {
    boardId: "board",
    nodeId: "child",
    code: "TEXT_CLIP",
    evidence: { scope: "clip-chain", measuredGlyphRects: 4 },
  };
  const measurements = new Map([
    [
      qualitySampleKey(context.boards[0]),
      {
        width: 768,
        findings: [
          item,
          item,
          { ...item, nodeId: "other" },
          { ...item, nodeId: "unknown" },
        ],
        expanded: [{ ...item, scenario: "text-expansion", factor: 1.3 }],
      },
    ],
  ]);
  const result = buildQualityReport(project, context, measurements);
  assert.equal(result.format, "designforge.quality-report");
  assert.equal(result.version, 1);
  assert.deepEqual(
    result.findings.map((f) => [f.ruleId, f.nodeId, f.scenario]),
    [
      ["QT02", "child", "normal"],
      ["QT02", "child", "text-expansion"],
    ],
  );
  assert.equal(result.coverage[0].status, "measured");
  assert.equal(qualityReportIsCurrent(result, project, context), true);
  assert.equal(
    qualityReportIsCurrent(
      result,
      project,
      qualityContext(project, { ...options, widthFor: () => 390 }),
    ),
    false,
  );
  assert.equal(
    qualityReportIsCurrent(
      result,
      project,
      qualityContext(project, { ...options, stateFor: () => null }),
    ),
    false,
  );
  assert.equal(
    qualityReportIsCurrent(
      result,
      { ...project, activeTheme: "night" },
      context,
    ),
    false,
  );
  assert.equal(JSON.stringify(project), initial);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), result);
  assert.throws(
    () =>
      qualityContext(project, {
        ...options,
        nodeIds: ["source-not-a-board-node"],
      }),
    /existing layer/,
  );
});
test("same instance source IDs on different owners remain distinct; incomplete DOM and report limits stay explicit", () => {
  const context = qualityContext(project, { scope: "project" });
  const item = {
    boardId: "board",
    nodeId: "instance",
    sourceId: "source",
    code: "TOUCH_TARGET",
    rect: { x: 0, y: 0, w: 30, h: 40 },
  };
  const measurements = new Map([
    [
      qualitySampleKey(context.boards[0]),
      {
        width: 800,
        findings: [
          item,
          item,
          { ...item, nodeId: "other" },
          { code: "AUDIT_LIMIT", boardId: "board" },
        ],
      },
    ],
  ]);
  const report = buildQualityReport(project, context, measurements, {
    maxFindings: 1,
  });
  assert.deepEqual(
    report.coverage.map((c) => c.status),
    ["partial", "unavailable"],
  );
  assert.equal(report.limits.truncated, true);
  assert.equal(report.findings.length, 1);
  assert.equal(report.findings[0].sourceId, "source");
  assert.equal(
    buildQualityReport(project, context, measurements).findings.length,
    2,
  );
});
test("a collision involving the selection points to the selected node even if the other node was measured first", () => {
  const context = qualityContext(project, {
    scope: "selection",
    boardId: "board",
    nodeIds: ["other"],
  });
  const base = {
    boardId: "board",
    code: "COLLISION",
    evidence: { overlapArea: 30 },
  };
  const measurements = new Map([
    [
      qualitySampleKey(context.boards[0]),
      {
        width: 800,
        findings: [
          { ...base, nodeId: "child", relatedNodeId: "other" },
          { ...base, nodeId: "other", relatedNodeId: "child" },
        ],
      },
    ],
  ]);
  const [finding, ...rest] = buildQualityReport(
    project,
    context,
    measurements,
  ).findings;
  assert.deepEqual(rest, []);
  assert.equal(finding.nodeId, "other");
  assert.equal(finding.relatedNodeId, "child");
});

test("a matrix keeps findings distinct by width and never claims measurements for absent samples", () => {
  const options = {
    scope: "board",
    boardId: "board",
    widthMode: "matrix",
    widthFor: () => 420,
    stateFor: () => ({ nodeId: "child", state: "focus" }),
  };
  const context = qualityContext(project, options);
  assert.deepEqual(
    context.boards.map((b) => [b.width, b.forcedState]),
    [
      [390, null],
      [768, null],
      [1440, null],
    ],
  );
  assert.throws(
    () => qualityContext(project, { ...options, scope: "project" }),
    /requires a board/,
  );
  const item = {
    boardId: "board",
    nodeId: "child",
    code: "TEXT_CLIP",
    evidence: { scope: "clip-chain" },
  };
  const measurements = new Map(
    context.boards
      .slice(0, 2)
      .map((b) => [
        qualitySampleKey(b),
        { width: b.width, findings: [item, item] },
      ]),
  );
  const report = buildQualityReport(project, context, measurements);
  assert.deepEqual(
    report.coverage.map((b) => [b.width, b.status]),
    [
      [390, "measured"],
      [768, "measured"],
      [1440, "unavailable"],
    ],
  );
  assert.deepEqual(
    report.findings.map((f) => f.width),
    [390, 768],
  );
  assert.ok(
    qualityReportIsCurrent(
      report,
      project,
      qualityContext(project, {
        ...options,
        widthFor: () => 700,
        stateFor: () => null,
      }),
    ),
  );
});

test("theme and state evidence at identical widths remains distinct and scoped", () => {
  const p = { ...project, themes: { night: {}, day: {} } };
  for (const [widthMode, count] of [
    ["themes", 3],
    ["states", 7],
  ]) {
    const context = qualityContext(p, {
      widthMode,
      scope: "selection",
      boardId: "board",
      nodeIds: ["child"],
    });
    const measurements = new Map(
      context.boards.map((v) => [
        qualitySampleKey(v),
        {
          width: v.width,
          findings: [{ boardId: "board", nodeId: "child", code: "TEXT_CLIP" }],
          observations: [{ nodeId: "other" }, { nodeId: "child" }],
        },
      ]),
    );
    assert.equal(measurements.size, count);
    const report = buildQualityReport(p, context, measurements);
    assert.equal(report.findings.length, count);
    assert.ok(report.coverage.every((c) => c.observations.length === 1));
    assert.equal(
      qualityReportIsCurrent(
        report,
        p,
        qualityContext(p, { scope: "board", boardId: "board" }),
      ),
      false,
    );
  }
});
test("custom scopes sample the inclusive boundary and its next pixel with a finite budget", () => {
  const p = {
    boards: [
      {
        id: "b",
        w: 850,
        nodes: Array.from({ length: 15 }, (_, i) => ({
          id: "n" + i,
          type: "button",
          responsive: [{ maxWidth: 300 + i * 10, changes: { w: 40 } }],
        })),
      },
    ],
  };
  const c = qualityContext(p, {
    scope: "board",
    boardId: "b",
    widthMode: "breakpoints",
  });
  assert.equal(c.boards.length, 24);
  assert.equal(c.omittedViews, 7);
  assert.deepEqual(
    c.boards.slice(0, 2).map((v) => v.width),
    [300, 301],
  );
});

test("report publication rejects missing evidence, mismatched views and invalid budgets", () => {
  const context = qualityContext(project, { scope: "board", boardId: "board" });
  const report = buildQualityReport(
    project,
    context,
    new Map([
      [
        qualitySampleKey(context.boards[0]),
        {
          width: 800,
          findings: [
            {
              boardId: "board",
              nodeId: "child",
              code: "TOUCH_TARGET",
              rect: { x: 0, y: 0, w: 24, h: 24 },
            },
          ],
        },
      ],
    ]),
  );
  assert.equal(assertQualityReport(report), report);
  for (const mutate of [
    (r) => delete r.findings[0].evidence.rect,
    (r) => r.coverage[0].width++,
    (r) => (r.findings[0].theme = "other"),
    (r) => (r.limits.maxFindings = 999),
    (r) => (r.findings[0].ruleId = "UNKNOWN"),
  ]) {
    const other = structuredClone(report);
    mutate(other);
    assert.throws(() => assertQualityReport(other), /Invalid quality/);
  }
});

test("empty state samples are partial and observations cannot leak from other selections", () => {
  const c = qualityContext(project, {
    scope: "selection",
    nodeIds: ["child"],
    boardId: "board",
    widthMode: "states",
  });
  const measured = new Map(
    c.boards.map((v) => [
      qualitySampleKey(v),
      {
        width: v.width,
        findings: [],
        observations: [
          { nodeId: "other", state: v.controlState, ruleId: "QI02" },
        ],
      },
    ]),
  );
  const report = assertQualityReport(buildQualityReport(project, c, measured));
  assert.equal(report.coverage[0].status, "measured");
  assert.ok(
    report.coverage
      .slice(1)
      .every(
        (v) =>
          v.status === "partial" &&
          v.reason.includes("未验证") &&
          !v.observations.length,
      ),
  );
});
