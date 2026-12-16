// Measurements only. DOM ranges expose text fragments, never the backing font
// face used for a particular glyph. Do not infer fallback from family names.
const scripts = {
  cjk: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u,
  latin: /\p{Script=Latin}/u,
  number: /\d{7,}|\p{Sc}\s*\d/u,
};
export function typographySample(el, style, hidden, scale) {
  const doc = el.ownerDocument,
    walker = doc.createTreeWalker(el, doc.defaultView.NodeFilter.SHOW_TEXT);
  const samples = {};
  let text,
    remaining = 4096;
  while (remaining > 0 && (text = walker.nextNode())) {
    if (hidden(text.parentElement)) continue;
    const content = text.data.slice(0, remaining);
    remaining -= content.length;
    for (const [script, regex] of Object.entries(scripts)) {
      if (samples[script]) continue;
      const match = regex.exec(content);
      if (!match) continue;
      const range = doc.createRange();
      range.setStart(text, match.index);
      range.setEnd(text, match.index + match[0].length);
      const rect = range.getClientRects()[0];
      if (!rect?.height) continue;
      const s = style(text.parentElement);
      samples[script] = {
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        fontWeight: s.fontWeight,
        lineHeight: s.lineHeight,
        fragmentHeightPx: Math.round((rect.height / scale) * 100) / 100,
        fragmentWidthPx: Math.round((rect.width / scale) * 100) / 100,
      };
    }
  }
  if (!(samples.cjk && samples.latin) && !samples.number) return null;
  return {
    ruleId: "QT03",
    method: "first-dom-range-fragment",
    glyphFallback: "unverified",
    samples,
  };
}
const properties = [
  "color",
  "backgroundColor",
  "borderTopColor",
  "opacity",
  "outlineStyle",
  "outlineWidth",
];
export function controlBaseline(el) {
  const s = el.ownerDocument.defaultView.getComputedStyle(el);
  return Object.fromEntries(properties.map((key) => [key, s[key]]));
}
export function controlSample(el, s, baseline) {
  const state = el.dataset.dfState;
  if (!state || !el.matches("button,input")) return null;
  const pseudo =
    state === "loading"
      ? el.ownerDocument.defaultView.getComputedStyle(el, "::before")
      : null;
  return {
    ruleId: "QI02",
    state,
    method: "forced-css",
    styleChanges: baseline
      ? properties
          .filter((key) => s[key] !== baseline[key])
          .map((property) => ({
            property,
            before: baseline[property],
            after: s[property],
          }))
      : null,
    interactiveStyles: el.hasAttribute("data-df-interactive"),
    foreground: s.color,
    fill: s.backgroundColor,
    border: s.borderTopColor,
    opacity: s.opacity,
    disabled: el.disabled,
    invalid: el.getAttribute("aria-invalid") === "true",
    ...(state === "focus"
      ? {
          outlineStyle: s.outlineStyle,
          outlineWidth: s.outlineWidth,
          outlineColor: s.outlineColor,
        }
      : {}),
    ...(pseudo
      ? { beforeContent: pseudo.content, beforeWidth: pseudo.width }
      : {}),
    recognizability: "unverified",
  };
}
