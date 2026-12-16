import { fillProposal } from "./quality-refinement.mjs";
import { escapeHtml as esc } from "./core.mjs";
const groups = {
  geometry: "布局",
  typography: "文字",
  color: "色彩",
  interaction: "交互",
};
const severities = { review: "需复核", suggestion: "可优化" };
function options(values, current) {
  return Object.entries(values)
    .map(
      ([value, label]) =>
        `<option value="${value}"${value === current ? " selected" : ""}>${label}</option>`,
    )
    .join("");
}
function peerSummary(f) {
  const labels = {
    gap: "间距",
    alignment: "对齐坐标",
    radiusPx: "圆角",
    borderPx: "边框",
    fill: "填充",
    stroke: "描边",
    color: "文字色",
  };
  return (f.evidence.differences || [])
    .map((d) => {
      const values =
        d.deltaPx === undefined
          ? `${d.actual}，参照 ${d.reference}`
          : `${d.actualPx ?? d.actual} px，参照 ${d.referencePx ?? d.reference} px（${d.deltaPx > 0 ? "+" : ""}${d.deltaPx} px）`;
      return `<p class="property-help">${esc(labels[d.field] || d.field)} · ${esc(values)} · #${esc(d.referenceNodeId)}</p>`;
    })
    .join("");
}
function reviewMarkup(project, report, f) {
  const proposal = fillProposal(project, report, f);
  if (!proposal) return "";
  return `<p class="property-help">填充 ${esc(proposal.before)} → ${esc(proposal.after)}。现有主题颜色相同，以后会跟随 Token 变化。</p><button type="button" class="btn-small" data-action="review-quality-fill" data-finding="${report.findings.indexOf(f)}">审核此项替换</button>`;
}
const stateLabels = {
  hover: "悬停",
  active: "按下",
  focus: "焦点",
  error: "错误",
  disabled: "禁用",
  loading: "加载",
};
const cssLabels = {
  color: "文字色",
  backgroundColor: "填充",
  borderTopColor: "边框色",
  opacity: "透明度",
  outlineStyle: "轮廓",
  outlineWidth: "轮廓宽度",
};
function observationSummary(report) {
  const entries = report.coverage.flatMap((view) =>
    view.observations.map((o) => ({ view, o })),
  );
  if (!entries.length) return "";
  const content = entries
    .slice(0, 48)
    .map(({ view, o }) => {
      const owner = "#" + o.nodeId + (o.sourceId ? " / 源 #" + o.sourceId : "");
      const title = [
        owner,
        view.boardId,
        view.width + " px",
        view.theme ?? "基础",
        stateLabels[o.state || view.controlState],
      ]
        .filter(Boolean)
        .join(" · ");
      const lines = [];
      if (o.ruleId === "QI02") {
        if (o.state === "focus")
          lines.push(
            o.outlineStyle === "none" || o.outlineWidth === "0px"
              ? "未测到 CSS 焦点轮廓"
              : "焦点轮廓 " + o.outlineStyle + " " + o.outlineWidth,
          );
        if (o.state === "loading")
          lines.push(
            "加载伪元素 " +
              (o.beforeContent === "none" ? "未生成" : o.beforeWidth),
          );
        if (o.state === "error")
          lines.push(o.invalid ? "已设置错误属性" : "未设置错误属性");
        if (o.disabled) lines.push("已禁用");
        if (o.styleChanges === null) lines.push("未采集默认样式");
        else if (!o.styleChanges.length)
          lines.push("抽样 CSS 属性与默认值相同");
        else
          for (const d of o.styleChanges)
            lines.push(
              cssLabels[d.property] + " " + d.before + " → " + d.after,
            );
      } else {
        for (const [key, v] of Object.entries(o.samples))
          lines.push(
            { cjk: "中日韩", latin: "拉丁", number: "数字或金额" }[key] +
              " · 字号 " +
              v.fontSize +
              " / 字重 " +
              v.fontWeight +
              " / 行高 " +
              v.lineHeight +
              " · 片段高 " +
              v.fragmentHeightPx +
              " px",
          );
      }
      return `<div class="quality-observation"><strong>${esc(title)}</strong>${lines.map((line) => `<p>${esc(line)}</p>`).join("")}</div>`;
    })
    .join("");
  return `<details class="quality-limits" data-quality-observations><summary>文字与控件实测（${entries.length}）</summary><p>字形回退、状态可识别性未验证。片段高度取自浏览器文字范围。</p>${content}${entries.length > 48 ? "<p>这里只显示前 48 条，完整记录见导出报告。</p>" : ""}</details>`;
}
export function qualityPanelMarkup(view, report, current, project) {
  const filtered = current
    ? report.findings.filter(
        (f) =>
          (!view.rule || view.rule === "all" || view.rule === f.ruleId) &&
          (view.group === "all" || view.group === f.group) &&
          (view.severity === "all" || view.severity === f.severity),
      )
    : [];
  const rows = filtered
    .slice(0, view.visible)
    .map(
      (f) => `<article class="quality-finding">
    <button type="button" class="issue-row" data-auditboard="${esc(f.boardId)}" data-auditnode="${esc(f.nodeId)}" data-quality-rule="${esc(f.ruleId)}" data-quality-width="${f.width}">
    <strong class="issue-code">${esc(f.ruleId)} · ${severities[f.severity]}</strong><span>${esc(f.title)}</span>
    <small>${esc(project.boards.find((b) => b.id === f.boardId)?.name || f.boardId)} · #${esc(f.nodeId)}${f.sourceId ? " / 源 #" + esc(f.sourceId) : ""} · ${f.width}px · ${esc(f.theme ?? "基础")} · ${esc(f.controlState ?? (report.context.widthMode === "preview" ? "预览" : "默认"))} · ${f.scenario === "text-expansion" ? "+30% 文字模拟" : "原稿"}</small></button>
    ${f.provenance.ownerLocked ? '<p class="property-help">图层或父级已锁定</p>' : ""}
    ${f.provenance.activeMaxWidths.length ? `<p class="property-help">${{ component: "组件源", instance: "实例", layer: "图层" }[f.provenance.breakpointOrigin]}断点 · ${f.provenance.activeMaxWidths.join(" / ")} px</p>` : ""}
    ${peerSummary(f)}
    <p class="property-help">${esc(f.guidance)}</p>
    ${reviewMarkup(project, report, f)}
    <details><summary>查看测量证据</summary><pre>${esc(JSON.stringify(f.evidence, null, 2))}</pre></details>
  </article>`,
    )
    .join("");
  const missing = current
    ? report.coverage.filter((c) => c.status !== "measured")
    : [];
  return `<section class="quality-panel" aria-label="本地设计质量">
    <div class="panel-section-title">本地设计质量 <small>检查只读</small></div>
    <p class="property-help">可测量当前预览或比较常用尺寸。圆角、字号和热区使用参考值。</p>
    <div class="singlefield"><label for="quality-scope">检查范围</label><select id="quality-scope">${options({ selection: "所选图层及子层", board: "当前画板", project: "所有画板" }, view.scope)}</select></div>
    <div class="singlefield"><label for="quality-widthMode">测量模式</label><select id="quality-widthMode"${view.scope === "project" ? " disabled" : ""}>${options({ preview: "当前预览", matrix: "390 / 768 / 1440 px", breakpoints: "自定义断点及边界", themes: "基础色与项目主题", states: "控件状态" }, view.widthMode)}</select></div>
    ${["matrix", "breakpoints"].includes(view.widthMode) ? '<p class="property-help">在隔离副本测量当前主题和普通控件状态；定位结果时切换到对应预览宽度。</p>' : ""}
    ${["themes", "states"].includes(view.widthMode) ? '<p class="property-help">按当前宽度隔离测量。定位只选中图层，保留画布主题和状态。状态模拟限适用控件，详细记录见检测边界。</p>' : ""}
    <label class="quality-expansion"><input id="quality-expansion" type="checkbox"${view.expansion ? " checked" : ""}> 同时模拟文字 +30%</label>
    <div class="button-row"><button type="button" class="btn-small primary" data-action="run-quality">运行质量检查</button><button type="button" class="btn-small" data-action="download-quality"${current ? "" : " disabled"}>导出质量报告</button></div>
    <p class="property-help" role="status" data-quality-status data-audit-stale="${report && !current ? "true" : "false"}">${current ? `本次测量：${report.findings.length} 项 · ${report.context.boards.length} 个测量视图` : report ? "质量报告已过期，请重新检查。" : "尚未运行质量检查。"}</p>
    ${
      current
        ? `${observationSummary(report)}<div class="singlefield"><label for="quality-rule">规则</label><select id="quality-rule">${options({ all: "全部规则", ...Object.fromEntries(report.findings.filter((f) => view.group === "all" || view.group === f.group).map((f) => [f.ruleId, f.ruleId + " · " + esc(f.title)])) }, view.rule)}</select></div><div class="fieldrow"><div class="fieldcol"><label for="quality-group">类别</label><select id="quality-group">${options({ all: "全部", ...groups }, view.group)}</select></div><div class="fieldcol"><label for="quality-severity">解读</label><select id="quality-severity">${options({ all: "全部", ...severities }, view.severity)}</select></div></div>
    ${report.context.omittedViews ? `<p class="property-help">最多测量 24 个宽度，另有 ${report.context.omittedViews} 个视图未验证。</p>` : ""}
    ${report.limits.truncated ? '<p class="property-help">报告达到条数上限；可缩小范围后复查。</p>' : ""}
    ${missing.map((c) => `<p class="property-help">${esc(c.boardId)} · ${c.width}px · ${esc(c.theme ?? "基础")} · ${esc(c.controlState ?? "预览")}：${esc(c.reason)}</p>`).join("")}
    ${rows || '<p class="property-help">当前筛选无结果。未检查的项目见检测边界。</p>'}
    ${filtered.length > view.visible ? `<button class="btn-small" type="button" data-action="more-quality">显示更多（${view.visible}/${filtered.length}）</button>` : ""}
    <details class="quality-limits"><summary>检测边界与上下文</summary>${report.limitations.map((v) => `<p class="property-help">${esc(v)}</p>`).join("")}<pre>${esc(JSON.stringify({ context: report.context, coverage: report.coverage }, null, 2))}</pre></details>`
        : ""
    }
  </section><div class="divider"></div>`;
}
