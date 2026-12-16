import { applyPatch, resolveToken } from "./core.mjs";
import { locateNode, isNodeLocked } from "./tree.mjs";
import {
  qualityReportIsCurrent,
  assertQualityReport,
} from "./quality-core.mjs";

// Findings are evidence only. Reconstruct a single permitted operation from
// the persisted layer and its siblings, never accept an operation from JSON.
export function fillProposal(project, report, finding) {
  if (
    finding.ruleId !== "QC01" ||
    finding.sourceId ||
    finding.scenario !== "normal" ||
    report.context.widthMode !== "preview" ||
    report.context.scope === "project" ||
    report.context.boards[0]?.forcedState ||
    report.limits.truncated ||
    report.coverage.length !== 1 ||
    report.coverage[0].status !== "measured" ||
    !report.findings.includes(finding) ||
    report.context.boards[0].boardId !== finding.boardId
  )
    return null;
  const diff = finding.evidence.differences.find((d) => d.field === "fill");
  if (
    !diff ||
    !/^#[a-f0-9]{6}$/i.test(diff.actual) ||
    !/^\$[a-z][a-z0-9]*$/i.test(diff.reference) ||
    !diff.computed ||
    diff.computed !== diff.referenceComputed
  )
    return null;
  const board = project.boards.find((b) => b.id === finding.boardId);
  const entry = board && locateNode(board, finding.nodeId);
  if (!entry || isNodeLocked(board, finding.nodeId)) return null;
  const { node, parent, siblings } = entry;
  if (
    !["flex", "grid"].includes(parent?.layout?.mode) ||
    !["button", "input", "pill"].includes(node.type) ||
    node.style?.fill !== diff.actual ||
    node.states ||
    node.textRuns
  )
    return null;
  let inScope = report.context.scope === "board";
  for (let layer = node; layer; layer = locateNode(board, layer.id)?.parent) {
    if (layer.responsive?.length) return null;
    if (report.context.nodeIds.includes(layer.id)) inScope = true;
  }
  if (
    !inScope ||
    siblings.length < 3 ||
    !siblings.some((n) => n.id === diff.referenceNodeId && n !== node)
  )
    return null;
  for (const n of siblings) {
    if (
      n.type !== node.type ||
      n.w !== node.w ||
      n.h !== node.h ||
      n.style?.fontSize !== node.style?.fontSize ||
      n.style?.fontWeight !== node.style?.fontWeight ||
      n.hidden ||
      n.disabled ||
      n.invalid ||
      n.loading ||
      n.responsive?.length ||
      n.states ||
      n.textRuns ||
      (n !== node && n.style?.fill !== diff.reference)
    )
      return null;
  }
  for (const theme of [{}, ...Object.values(project.themes || {})]) {
    const value = resolveToken(diff.reference, { ...project.tokens, ...theme });
    if (
      typeof value !== "string" ||
      value.toLowerCase() !== diff.actual.toLowerCase()
    )
      return null;
  }
  return {
    baseHash: report.baseHash,
    boardId: board.id,
    nodeId: node.id,
    before: node.style.fill,
    after: diff.reference,
  };
}

export function applyApprovedFill(project, report, context, index, approved) {
  if (!qualityReportIsCurrent(report, project, context))
    throw Error("报告已过期，请重新检查");
  assertQualityReport(report);
  const finding = report.findings[index];
  const proposal = finding && fillProposal(project, report, finding);
  if (
    !proposal ||
    !approved ||
    JSON.stringify(proposal) !== JSON.stringify(approved)
  )
    throw Error("审批内容不匹配或图层不可修改");
  return applyPatch(project, {
    format: "designforge.patch",
    version: 1,
    baseHash: proposal.baseHash,
    ops: [
      {
        kind: "set-node",
        boardId: proposal.boardId,
        nodeId: proposal.nodeId,
        changes: { style: { fill: proposal.after } },
      },
    ],
  });
}
