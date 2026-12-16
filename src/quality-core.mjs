import { collectBoardBreakpoints } from "./board-breakpoints.mjs";
import { INTERACTION_STATES } from "./interaction-states.mjs";
import { hashProject, materializeInstance } from "./core.mjs";
import { flattenNodes } from "./tree.mjs";

export const QUALITY_FORMAT = "designforge.quality-report";
export const QUALITY_LIMIT = 240;
export const QUALITY_SAMPLE_WIDTHS = Object.freeze([390, 768, 1440]);
export const qualitySampleKey = (view) =>
  JSON.stringify([view.boardId, view.width, view.theme, view.controlState]);
export const QUALITY_SCOPES = Object.freeze(["selection", "board", "project"]);

// Two dimensions: what was observed, and how strongly it should be interpreted.
export const QUALITY_RULES = Object.freeze({
  QG01: Object.freeze({
    group: "geometry",
    severity: "suggestion",
    basis: "heuristic",
    title: "嵌套圆角",
    guidance:
      "复核边框与留白；若要视觉同心，可考虑建议半径。刻意对比时可以忽略。",
  }),
  QG02: Object.freeze({
    group: "geometry",
    severity: "suggestion",
    basis: "heuristic",
    title: "同变体间距或对齐差异",
    guidance:
      "对照同父级等尺寸的多数样本复核。用途不同、光学偏移或品牌强调时可忽略。",
  }),
  QG03: Object.freeze({
    group: "geometry",
    severity: "suggestion",
    basis: "heuristic",
    title: "同组控件边框或圆角差异",
    guidance:
      "对照同父级等尺寸的多数样本复核。用途不同、光学偏移或品牌强调时可忽略。",
  }),
  QC01: Object.freeze({
    group: "color",
    severity: "suggestion",
    basis: "heuristic",
    title: "同组控件颜色 Token 差异",
    guidance:
      "对照同父级等尺寸的多数样本复核。用途不同、光学偏移或品牌强调时可忽略。",
  }),
  QG05: Object.freeze({
    group: "geometry",
    severity: "review",
    basis: "measured",
    title: "图层超出边界",
    guidance: "检查容器尺寸、内边距或断点约束，确认超出是否有意。",
  }),
  QG06: Object.freeze({
    group: "geometry",
    severity: "suggestion",
    basis: "heuristic",
    title: "同级图层重叠",
    guidance: "检查重叠是否符合设计意图。",
  }),
  QT01: Object.freeze({
    group: "typography",
    severity: "suggestion",
    basis: "heuristic",
    title: "小字号文字",
    guidance: "实际字号低于 12 CSS px。按用途和阅读距离复核。",
  }),
  QT02: Object.freeze({
    group: "typography",
    severity: "review",
    basis: "measured",
    title: "文字被裁切",
    guidance: "查看文本、字号、行高与容器，处理有意省略以外的裁切。",
  }),
  QT05: Object.freeze({
    group: "typography",
    severity: "review",
    basis: "measured",
    title: "文字超出文本盒",
    guidance: "检查换行与内容撑开，避免文字覆盖周围内容。",
  }),
  QC02: Object.freeze({
    group: "color",
    severity: "review",
    basis: "measured",
    title: "控件文字配色对比偏低",
    guidance:
      "复核实测前景与控件自身不透明填充。4.5 / 3 是参考对比度，此检查不评估遮挡或完整 WCAG。",
  }),
  QI01: Object.freeze({
    group: "interaction",
    severity: "review",
    basis: "heuristic",
    title: "控件尺寸偏小",
    guidance: "按实际目标平台检查热区。44×44 CSS px 是设计参考值。",
  }),
});
const CODE_TO_RULE = {
  PEER_LAYOUT: "QG02",
  PEER_EDGE: "QG03",
  PEER_TOKEN: "QC01",
  NESTED_RADIUS: "QG01",
  RENDER_OVERFLOW: "QG05",
  COLLISION: "QG06",
  MEASURED_TEXT_SIZE: "QT01",
  TEXT_CLIP: "QT02",
  TEXT_OVERFLOW: "QT05",
  TOUCH_TARGET: "QI01",
  LOCAL_CONTRAST: "QC02",
};
export const QUALITY_LIMITATIONS = Object.freeze([
  "仅检查列出的视图，未执行各维度的全排列。混排范围高度不等于字形墨迹高度。",
  "控件状态只测隔离样式或当前预览。无适用控件或无证据时未验证，真实键盘、辅助技术及业务操作未验证。",
  "不判断遮挡、透明叠色、真实字形回退、语义层级和完整 WCAG；建议不代表设计错误。",
]);
const round = (n) => Math.round(n * 100) / 100;
const opaqueRgb = (value) => {
  const match =
    /^rgb\(\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?),\s*(\d+(?:\.\d+)?)\s*\)$/.exec(
      value,
    );
  if (!match) return null;
  const channels = match.slice(1).map(Number);
  return channels.every((n) => n >= 0 && n <= 255) ? channels : null;
};
export function localContrastEvidence({
  color,
  background,
  fontSize,
  fontWeight,
  opaqueChain,
}) {
  const fg = opaqueRgb(color),
    bg = opaqueRgb(background);
  if (
    !fg ||
    !bg ||
    !opaqueChain ||
    !Number.isFinite(fontSize) ||
    !Number.isFinite(fontWeight)
  )
    return null;
  const luminance = (rgb) =>
    rgb.reduce((sum, c, i) => {
      const s = c / 255,
        linear = s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
      return sum + linear * [0.2126, 0.7152, 0.0722][i];
    }, 0);
  const a = luminance(fg),
    b = luminance(bg);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const reference =
    fontSize >= 24 || (fontSize >= 56 / 3 && fontWeight >= 700) ? 3 : 4.5;
  return ratio < reference
    ? {
        ratio: round(ratio),
        reference,
        foreground: color,
        background,
        fontSizePx: fontSize,
        fontWeight,
        method: "computed-own-opaque-fill",
      }
    : null;
}
export function nestedRadiusEvidence(parent, child) {
  if (
    !parent?.painted ||
    !child?.painted ||
    !parent.container ||
    !child.container
  )
    return null;
  if (
    ![parent.radius, parent.border, child.radius, child.border].every(
      Number.isFinite,
    )
  )
    return null;
  const p = parent.rect,
    c = child.rect;
  const insets = [
    c.x - p.x,
    c.y - p.y,
    p.x + p.w - c.x - c.w,
    p.y + p.h - c.y - c.h,
  ];
  // Equal outsets and uniform borders make the simple concentric model applicable.
  if (
    Math.min(...insets) < parent.border + 1 ||
    Math.max(...insets) - Math.min(...insets) > 1
  )
    return null;
  if (!(parent.radius > 0)) return null;
  if (
    parent.radius * 2 >= Math.min(p.w, p.h) ||
    child.radius * 2 >= Math.min(c.w, c.h)
  )
    return null;
  const inset = insets.reduce((sum, n) => sum + n, 0) / 4;
  const expected = Math.max(
    0,
    parent.radius - parent.border - (inset - parent.border),
  );
  if (Math.abs(expected - child.radius) < 3) return null;
  return {
    outerRadiusPx: round(parent.radius),
    innerRadiusPx: round(child.radius),
    parentBorderPx: round(parent.border),
    insetFromOuterEdgePx: round(inset),
    gapFromInnerBorderPx: round(inset - parent.border),
    suggestedRadiusPx: round(expected),
  };
}

export function qualityContext(
  project,
  {
    scope,
    boardId,
    nodeIds = [],
    widthFor = (b) => b.w,
    stateFor = () => null,
    locale = null,
    expansion = false,
    widthMode = "preview",
  },
) {
  if (!QUALITY_SCOPES.includes(scope)) throw Error("Unknown quality scope");
  if (
    !["preview", "matrix", "breakpoints", "themes", "states"].includes(
      widthMode,
    ) ||
    (widthMode !== "preview" && scope === "project")
  )
    throw Error("Size comparison requires a board or a selection");
  const boards =
    scope === "project"
      ? project.boards
      : project.boards.filter((b) => b.id === boardId);
  if (!boards.length) throw Error("Missing quality scope board");
  const roots = scope === "selection" ? [...new Set(nodeIds)].sort() : [];
  if (scope === "selection") {
    const known = new Set(flattenNodes(boards[0].nodes).map((e) => e.node.id));
    if (!roots.length || roots.some((id) => !known.has(id)))
      throw Error("Select at least one existing layer");
  }
  const samples = boards.flatMap((b) => {
    const base = {
      boardId: b.id,
      width: widthFor(b),
      theme: project.activeTheme || null,
      forcedState: null,
      controlState: null,
    };
    switch (widthMode) {
      case "matrix":
        return QUALITY_SAMPLE_WIDTHS.map((width) => ({ ...base, width }));
      case "breakpoints": {
        const widths = new Set([b.w]);
        for (const { maxWidth } of collectBoardBreakpoints(b, project)) {
          widths.add(maxWidth);
          if (maxWidth < 2400) widths.add(Math.min(2400, maxWidth + 1));
        }
        return [...widths]
          .sort((a, b) => a - b)
          .map((width) => ({ ...base, width }));
      }
      case "themes":
        return [null, ...Object.keys(project.themes || {}).sort()].map(
          (theme) => ({ ...base, theme }),
        );
      case "states":
        return [null, ...INTERACTION_STATES].map((controlState) => ({
          ...base,
          controlState,
        }));
      default:
        return [{ ...base, forcedState: stateFor(b) }];
    }
  });
  const limit = widthMode === "breakpoints" ? 24 : samples.length;
  return {
    scope,
    widthMode,
    nodeIds: roots,
    theme: project.activeTheme || null,
    locale,
    scenario: expansion ? "normal-and-text-expansion" : "normal",
    boards: samples.slice(0, limit),
    omittedViews: Math.max(0, samples.length - limit),
  };
}
export function qualityReportIsCurrent(report, project, context) {
  return (
    report?.format === QUALITY_FORMAT &&
    report.version === 1 &&
    report.baseHash === hashProject(project) &&
    JSON.stringify(report.context) === JSON.stringify(context)
  );
}

function targets(board, roots) {
  const result = new Set(),
    rootSet = new Set(roots);
  for (const { node, parent } of flattenNodes(board.nodes))
    if (!roots.length || rootSet.has(node.id) || result.has(parent?.id))
      result.add(node.id);
  return result;
}

// Keep selection ownership separate from the projected layer that supplied CSS.
function provenanceFor(board, project) {
  const owners = new Map(),
    sources = new Map();
  for (const { node, parent } of flattenNodes(board.nodes)) {
    const locked = !!node.locked || !!owners.get(parent?.id)?.locked;
    owners.set(node.id, { node, locked });
  }
  return (finding, width) => {
    const { node, locked } = owners.get(finding.nodeId);
    let target = node,
      origin = "layer";
    if (node.type === "instance") {
      if (!sources.has(node.id)) {
        const root = materializeInstance(node, project);
        sources.set(
          node.id,
          new Map(flattenNodes([root]).map(({ node: n }) => [n.id, n])),
        );
      }
      target = sources.get(node.id).get(finding.sourceId || node.id);
      origin =
        finding.sourceId || !Object.hasOwn(node, "responsive")
          ? "component"
          : "instance";
    }
    return {
      ownerLocked: locked,
      breakpointOrigin: origin,
      activeMaxWidths: (target?.responsive || [])
        .map((r) => r.maxWidth)
        .filter((w) => width <= w)
        .sort((a, b) => b - a),
    };
  };
}

/** Assemble a read-only report from this app's bounded measurements. Never imports patches. */
export function buildQualityReport(
  project,
  context,
  measurements,
  { maxFindings = QUALITY_LIMIT } = {},
) {
  if (
    !Number.isInteger(maxFindings) ||
    maxFindings < 1 ||
    maxFindings > QUALITY_LIMIT
  )
    throw Error("Invalid quality result limit");
  const findings = [],
    coverage = [],
    seen = new Set(),
    provenance = new Map();
  let truncated = false;
  for (const view of context.boards) {
    const board = project.boards.find((b) => b.id === view.boardId);
    if (!board) throw Error("Unknown quality report board");
    if (!provenance.has(board.id))
      provenance.set(board.id, provenanceFor(board, project));
    const ids = targets(board, context.nodeIds),
      measured = measurements.get(qualitySampleKey(view));
    const incomplete =
      measured?.findings.some((f) => f.code === "AUDIT_LIMIT") ?? false;
    const scenarioIncomplete =
      context.scenario === "normal-and-text-expansion" &&
      (!measured?.expanded ||
        measured.expanded.some((f) => f.code === "AUDIT_LIMIT"));
    const observations = structuredClone(
      (measured?.observations || []).filter((o) => ids.has(o.nodeId)),
    );
    const missingControl =
      view.controlState &&
      !observations.some(
        (o) => o.ruleId === "QI02" && o.state === view.controlState,
      );
    coverage.push({
      boardId: board.id,
      width: view.width,
      theme: view.theme,
      controlState: view.controlState,
      observations,
      status: !measured
        ? "unavailable"
        : incomplete || scenarioIncomplete || missingControl
          ? "partial"
          : "measured",
      ...(measured ? { measuredWidth: measured.width } : {}),
      reason: !measured
        ? "找不到可测量画板。"
        : incomplete || scenarioIncomplete
          ? "测量或文字模拟达到预算，部分内容未检查。"
          : missingControl
            ? "范围内无可测控件状态，未验证。"
            : null,
    });
    for (let f of [
      ...(measured?.findings || []),
      ...(measured?.expanded || []),
    ]) {
      const ruleId = CODE_TO_RULE[f.code],
        rule = QUALITY_RULES[ruleId],
        scenario =
          f.scenario === "text-expansion" ? "text-expansion" : "normal";
      if (!rule || f.boardId !== board.id) continue;
      if (!ids.has(f.nodeId)) {
        if (!ids.has(f.relatedNodeId)) continue;
        f = {
          ...f,
          nodeId: f.relatedNodeId,
          sourceId: f.relatedSourceId,
          relatedNodeId: f.nodeId,
          relatedSourceId: f.sourceId,
          rect: undefined,
        };
      }
      const pair = f.relatedNodeId
        ? [
            [f.nodeId, f.sourceId || null],
            [f.relatedNodeId, f.relatedSourceId || null],
          ].sort()
        : null;
      const key = JSON.stringify([
        board.id,
        view.width,
        view.theme,
        view.controlState,
        ruleId,
        scenario,
        pair ?? [f.nodeId, f.sourceId || null],
      ]);
      if (seen.has(key)) continue;
      seen.add(key);
      if (findings.length === maxFindings) {
        truncated = true;
        continue;
      }
      findings.push({
        ruleId,
        group: rule.group,
        severity: rule.severity,
        basis: rule.basis,
        boardId: board.id,
        width: view.width,
        theme: view.theme,
        controlState: view.controlState,
        nodeId: f.nodeId,
        sourceId: f.sourceId || null,
        relatedNodeId: f.relatedNodeId || null,
        relatedSourceId: f.relatedSourceId || null,
        scenario,
        provenance: provenance.get(board.id)(f, view.width),
        title: rule.title,
        guidance: rule.guidance,
        evidence: structuredClone({
          ...(f.rect ? { rect: f.rect } : {}),
          ...f.evidence,
        }),
      });
    }
  }
  return {
    format: QUALITY_FORMAT,
    version: 1,
    baseHash: hashProject(project),
    context: structuredClone(context),
    findings,
    coverage,
    limits: { maxFindings, truncated },
    limitations: [...QUALITY_LIMITATIONS],
  };
}

// Validate before publishing a browser snapshot. This is not an import API.
export function assertQualityReport(report) {
  const fail = () => {
    throw Error("Invalid quality report or missing measurement evidence");
  };
  const finite = Number.isFinite;
  const rect = (r) => r && [r.x, r.y, r.w, r.h].every(finite);
  const context = report?.context;
  if (
    report?.format !== QUALITY_FORMAT ||
    report.version !== 1 ||
    !/^[a-f0-9]{8}$/.test(report.baseHash) ||
    !QUALITY_SCOPES.includes(context?.scope) ||
    !Array.isArray(context.boards) ||
    !context.boards.length ||
    !Array.isArray(report.coverage) ||
    report.coverage.length !== context.boards.length ||
    !Array.isArray(report.findings) ||
    !Number.isInteger(report.limits?.maxFindings) ||
    report.limits.maxFindings < 1 ||
    report.limits.maxFindings > QUALITY_LIMIT ||
    report.findings.length > report.limits.maxFindings ||
    typeof report.limits.truncated !== "boolean"
  )
    fail();
  const keys = new Set();
  for (const [i, c] of report.coverage.entries()) {
    if (
      !c ||
      !c.boardId ||
      !finite(c.width) ||
      c.width <= 0 ||
      qualitySampleKey(c) !== qualitySampleKey(context.boards[i]) ||
      !["measured", "partial", "unavailable"].includes(c.status) ||
      !Array.isArray(c.observations) ||
      c.observations.length > 80 ||
      (c.status !== "measured" && !c.reason) ||
      (c.status !== "unavailable" &&
        !(finite(c.measuredWidth) && c.measuredWidth > 0))
    )
      fail();
    if (c.status !== "unavailable") keys.add(qualitySampleKey(c));
    for (const o of c.observations) {
      if (
        !o?.nodeId ||
        !(
          (o.ruleId === "QT03" &&
            o.glyphFallback === "unverified" &&
            o.samples) ||
          (o.ruleId === "QI02" &&
            INTERACTION_STATES.includes(o.state) &&
            o.recognizability === "unverified")
        )
      )
        fail();
    }
  }
  for (const f of report.findings) {
    const rule = QUALITY_RULES[f?.ruleId],
      e = f?.evidence;
    if (
      !rule ||
      !e ||
      !keys.has(qualitySampleKey(f)) ||
      !f.nodeId ||
      f.group !== rule.group ||
      f.severity !== rule.severity ||
      f.basis !== rule.basis ||
      !["normal", "text-expansion"].includes(f.scenario)
    )
      fail();
    switch (f.ruleId) {
      case "QG01":
        if (
          ![e.innerRadiusPx, e.suggestedRadiusPx, e.insetFromOuterEdgePx].every(
            finite,
          )
        )
          fail();
        break;
      case "QG02":
      case "QG03":
      case "QC01":
        if (
          !e.condition ||
          !Array.isArray(e.differences) ||
          !e.differences.length ||
          e.differences.some(
            (d) =>
              !d.referenceNodeId ||
              !d.field ||
              (f.ruleId === "QC01"
                ? typeof d.reference !== "string" ||
                  typeof d.actual !== "string"
                : !finite(d.deltaPx)),
          )
        )
          fail();
        break;
      case "QG05":
        if (!rect(e.bounds)) fail();
        break;
      case "QG06":
        if (!rect(e.overlap) || !finite(e.overlapArea)) fail();
        break;
      case "QT01":
        if (!finite(e.fontSizePx)) fail();
        break;
      case "QT02":
      case "QT05":
        if (
          !e.scope ||
          !(finite(e.measuredGlyphRects) || finite(e.measuredTextWidth))
        )
          fail();
        break;
      case "QC02":
        if (!finite(e.ratio) || !finite(e.reference)) fail();
        break;
      case "QI01":
        if (!rect(e.rect)) fail();
        break;
      default:
        fail();
    }
  }
  return report;
}
