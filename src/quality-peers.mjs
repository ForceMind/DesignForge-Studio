import { flattenNodes } from "./tree.mjs";
import { activeBreakpoint } from "./responsive.mjs";

// Require a single exception with at least two agreeing witnesses. Never
// choose a baseline from two peers, a tie or an alternating pattern.
function outlier(values) {
  if (values.length < 3) return;
  const counts = new Map();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  if (counts.size !== 2) return;
  const index = values.findIndex((v) => counts.get(v) === 1);
  if (index >= 0)
    return {
      index,
      actual: values[index],
      reference: values[index === 0 ? 1 : 0],
    };
}
const px = (n) => Math.round(n * 100) / 100;
// Zoom transforms yield fractional CSS pixels. Group at CSS pixel precision, retain measured values.
function spatialOutlier(values) {
  const diff = outlier(values.map(Math.round));
  if (!diff) return;
  const i = diff.index;
  return { index: i, actual: px(values[i]), reference: px(values[i ? 0 : 1]) };
}
export function comparePeers(board, records, width, append) {
  const visible = new Map(
    records.filter((r) => !r.sourceId).map((r) => [r.nodeId, r]),
  );
  const groups = new Map(),
    blocked = new Set();
  for (const { node, parent, siblings } of flattenNodes(board.nodes)) {
    const r = visible.get(node.id);
    if (
      !r ||
      blocked.has(parent) ||
      activeBreakpoint(node, width) ||
      r.exception ||
      node.disabled ||
      node.loading ||
      node.invalid ||
      Object.keys(node.overrides || {}).length
    ) {
      blocked.add(node);
      continue;
    }
    const instance = node.type === "instance";
    const flow = ["flex", "grid"].includes(parent?.layout?.mode);
    if (!instance && !(flow && ["button", "input", "pill"].includes(node.type)))
      continue;
    const role = instance
      ? [node.componentId, node.variantId]
      : [node.type, node.style?.fontSize, node.style?.fontWeight];
    const key = JSON.stringify([
      parent?.id,
      role,
      Math.round(r.rect.w),
      Math.round(r.rect.h),
    ]);
    if (!groups.has(key))
      groups.set(key, { items: [], parent, siblings, role, instance });
    groups.get(key).items.push({ node, r });
  }
  for (const { items, parent, siblings, role, instance } of groups.values()) {
    if (items.length < 3) continue;
    const context = {
      parentId: parent?.id ?? null,
      role,
      count: items.length,
      condition: instance
        ? "same-component-variant-size"
        : "same-flow-control-type-size-text-style",
    };
    const changes = new Map();
    function note(code, index, detail, witness) {
      const target = items[index].r;
      if (!changes.has(target)) changes.set(target, new Map());
      const byCode = changes.get(target);
      if (!byCode.has(code)) byCode.set(code, []);
      byCode
        .get(code)
        .push({ ...detail, referenceNodeId: items[witness].r.nodeId });
    }
    // Only infer adjacent gaps in a complete, single line of identical instances.
    if (instance && siblings.length === items.length) {
      for (const [axis, cross, size, depth] of [
        ["x", "y", "w", "h"],
        ["y", "x", "h", "w"],
      ]) {
        const rects = items.map((i) => i.r.rect);
        const offsets = rects.map((r) => r[cross]);
        if (Math.max(...offsets) - Math.min(...offsets) > rects[0][depth] / 4)
          continue;
        const gaps = rects
          .slice(1)
          .map((r, i) => px(r[axis] - rects[i][axis] - rects[i][size]));
        if (gaps.some((g) => g < 0)) continue;
        const gap = spatialOutlier(gaps);
        if (gap && Math.abs(gap.actual - gap.reference) > 1) {
          const i = gap.index + 1,
            ref = i === 1 ? 2 : 1;
          note(
            "PEER_LAYOUT",
            i,
            {
              field: "gap",
              axis,
              previousNodeId: items[i - 1].node.id,
              referencePreviousNodeId: items[ref - 1].node.id,
              actualPx: gap.actual,
              referencePx: gap.reference,
              deltaPx: px(gap.actual - gap.reference),
            },
            ref,
          );
        }
        const offset = spatialOutlier(offsets);
        if (offset && Math.abs(offset.actual - offset.reference) > 1)
          note(
            "PEER_LAYOUT",
            offset.index,
            {
              field: "alignment",
              axis: cross,
              actualPx: offset.actual,
              referencePx: offset.reference,
              deltaPx: px(offset.actual - offset.reference),
            },
            offset.index ? 0 : 1,
          );
      }
    }
    // Instance style is itself an override. Never recommend harmonizing it.
    if (!instance) {
      for (const field of ["fill", "color", "stroke", "borderPx", "radiusPx"]) {
        const numeric = field.endsWith("Px");
        const values = items.map(({ node, r }) =>
          numeric ? r[field] : node.style?.[field],
        );
        if (
          values.some((v) =>
            numeric ? !Number.isFinite(v) : typeof v !== "string",
          )
        )
          continue;
        const diff = outlier(values);
        if (!diff || (!numeric && !diff.reference.startsWith("$"))) continue;
        if (
          !numeric &&
          (!items[0].r[field] ||
            items.some(({ r }) => r[field] !== items[0].r[field]) ||
            (field === "stroke" && items.some(({ r }) => !r.borderPx)))
        )
          continue;
        const { index, actual, reference } = diff,
          witness = index ? 0 : 1;
        note(
          numeric ? "PEER_EDGE" : "PEER_TOKEN",
          index,
          {
            field,
            actual,
            reference,
            ...(numeric
              ? { deltaPx: px(actual - reference) }
              : {
                  computed: items[index].r[field],
                  referenceComputed: items[witness].r[field],
                }),
          },
          witness,
        );
      }
    }
    for (const [r, entries] of changes)
      for (const [code, differences] of entries)
        append(r, code, { ...context, differences });
  }
}
