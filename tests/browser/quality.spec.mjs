import { test, expect } from "@playwright/test";
import fs from "node:fs/promises";
import {
  DEFAULT_TOKENS,
  hashProject,
  validateProject,
} from "../../src/core.mjs";

const storageKey = "designforge.project.v1";
const node = (id, type, x, y, w, h, style = {}, text = "") => ({
  id,
  name: id,
  type,
  x,
  y,
  w,
  h,
  style,
  text,
});
const fixture = () => {
  const small = node(
    "small",
    "button",
    20,
    20,
    38,
    38,
    { fill: "#DDDDDD", color: "#BBBBBB", fontSize: 10 },
    "A",
  );
  const rounded = {
    ...node("outer", "frame", 140, 20, 210, 110, {
      radius: 25,
      fill: "#EEEEEE",
      stroke: "#000000",
      strokeWidth: 2,
    }),
    children: [
      node("inner", "frame", 6, 6, 194, 94, { radius: 25, fill: "#FFFFFF" }),
    ],
  };
  const source = {
    ...node("root", "frame", 0, 0, 140, 85),
    children: [
      node(
        "sourceButton",
        "button",
        5,
        5,
        34,
        34,
        { fill: "#222222", color: "#FFFFFF" },
        "OK",
      ),
    ],
  };
  const instance = {
    ...node("instance", "instance", 30, 170, 140, 85),
    componentId: "buttonCard",
    variantId: "default",
    overrides: {},
  };
  return {
    format: "designforge.project",
    version: 1,
    id: "quality",
    title: "Quality workbench",
    tokens: DEFAULT_TOKENS,
    updatedAt: "2026-11-19T00:00:00.000Z",
    comments: [],
    components: [
      {
        id: "buttonCard",
        name: "Button Card",
        variants: [{ id: "default", name: "Default", root: source }],
      },
    ],
    boards: [
      {
        id: "first",
        name: "Main",
        x: 0,
        y: 60,
        w: 800,
        h: 500,
        bg: "#FFFFFF",
        nodes: [
          small,
          rounded,
          {
            ...node(
              "off",
              "button",
              75,
              20,
              38,
              38,
              { fill: "#FFFFFF", color: "#FFFFFF" },
              "A",
            ),
            disabled: true,
          },
          node(
            "clip",
            "text",
            20,
            482,
            260,
            17,
            { fontSize: 28 },
            "中文 English 123456789",
          ),
          node(
            "expand",
            "input",
            310,
            220,
            124,
            44,
            { fontSize: 16 },
            "WWWWWW",
          ),
          {
            ...node(
              "responsive",
              "button",
              180,
              195,
              80,
              48,
              { fill: "#DDDDDD", color: "#111111" },
              "OK",
            ),
            responsive: [{ maxWidth: 600, changes: { w: 36 } }],
            states: { focus: { style: { fill: "#BBBBBB", color: "#BBBBBB" } } },
          },
        ],
      },
      {
        id: "second",
        name: "Second",
        x: 900,
        y: 60,
        w: 700,
        h: 500,
        bg: "#FFFFFF",
        nodes: [instance],
      },
    ],
  };
};
const stored = (page) =>
  page.evaluate((key) => localStorage.getItem(key), storageKey);
async function open(page, p = fixture()) {
  expect(validateProject(p)).toEqual([]);
  await page.goto("/");
  await page.locator("#upload-json").setInputFiles({
    name: "quality.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(p)),
  });
  await expect(page.locator('[data-board="first"]')).toBeVisible();
  await page.locator('[data-board="first"]').click();
  await page.locator('[data-righttab="audit"]').click();
}
async function run(page) {
  await page.locator('[data-action="run-quality"]').click();
  await expect(page.locator("[data-quality-status]")).toContainText("本次测量");
}
async function download(page) {
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.locator('[data-action="download-quality"]').click(),
  ]);
  expect(file.suggestedFilename()).toBe("designforge-quality.json");
  return JSON.parse(await fs.readFile(await file.path(), "utf8"));
}
test("local report measures, deduplicates, filters, downloads and locates a projected source without writes", async ({
  page,
}, info) => {
  await open(page);
  const before = await stored(page);
  await page.locator("#quality-scope").selectOption("project");
  await run(page);
  const report = await download(page);
  expect(report.format).toBe("designforge.quality-report");
  expect(report.baseHash).toBe(hashProject(JSON.parse(before)));
  expect(report.coverage.map((c) => c.status)).toEqual([
    "measured",
    "measured",
  ]);
  expect(
    report.findings.filter((f) => f.ruleId === "QI01" && f.nodeId === "small"),
  ).toHaveLength(1);
  expect(
    report.findings.some(
      (f) => f.nodeId === "off" && ["QC02", "QI01"].includes(f.ruleId),
    ),
  ).toBe(false);
  expect(
    report.findings.find((f) => f.ruleId === "QG01" && f.nodeId === "inner")
      .evidence.suggestedRadiusPx,
  ).toBeCloseTo(17, 0);
  expect(
    report.findings.some((f) => f.ruleId === "QT02" && f.nodeId === "clip"),
  ).toBe(true);
  expect(
    report.findings.some((f) => f.ruleId === "QT01" && f.nodeId === "small"),
  ).toBe(true);
  expect(
    report.findings.some((f) => f.ruleId === "QC02" && f.nodeId === "small"),
  ).toBe(true);
  expect(await stored(page)).toBe(before);
  await page.screenshot({ path: info.outputPath("quality-panel.png") });
  await page.locator("#quality-group").selectOption("interaction");
  await expect(page.locator('[data-quality-rule="QG01"]')).toHaveCount(0);
  const projection = page.locator(
    '[data-quality-rule="QI01"][data-auditnode="instance"]',
  );
  await expect(projection).toContainText("sourceButton");
  await projection.click();
  await expect(page.locator('[data-prop="name"]')).toHaveValue("instance");
  await expect(
    page.locator('[data-artboard="second"] [data-node-id="instance"]'),
  ).toHaveClass(/is-selected/);
  expect(await stored(page)).toBe(before);
});
test("selection, actual breakpoint width, forced state, text stress and project changes invalidate the right snapshot", async ({
  page,
}) => {
  await open(page);
  const before = await stored(page);
  await page.locator('[data-node="responsive"]').click();
  await page.locator("#quality-scope").selectOption("selection");
  await run(page);
  let report = await download(page);
  expect(report.context.nodeIds).toEqual(["responsive"]);
  expect(report.findings.some((f) => f.ruleId === "QI01")).toBe(false);
  await page.locator("#preview-width").selectOption("600");
  await expect(page.locator("[data-quality-status]")).toHaveAttribute(
    "data-audit-stale",
    "true",
  );
  await expect(page.locator('[data-action="download-quality"]')).toBeDisabled();
  await run(page);
  report = await download(page);
  expect(report.coverage[0].measuredWidth).toBeCloseTo(600, 0);
  expect(
    report.findings.some(
      (f) => f.ruleId === "QI01" && f.evidence.rect.w === 36,
    ),
  ).toBe(true);
  await page.locator('[data-righttab="properties"]').click();
  await page.locator("#state-preview").selectOption("focus");
  await page.locator('[data-righttab="audit"]').click();
  await expect(page.locator("[data-quality-status]")).toHaveAttribute(
    "data-audit-stale",
    "true",
  );
  await run(page);
  report = await download(page);
  expect(report.context.boards[0].forcedState).toEqual({
    nodeId: "responsive",
    state: "focus",
  });
  await page.locator("#quality-scope").selectOption("board");
  await page.locator("#quality-expansion").check();
  await run(page);
  report = await download(page);
  expect(report.context.scenario).toBe("normal-and-text-expansion");
  expect(
    report.findings.some(
      (f) =>
        f.scenario === "text-expansion" &&
        f.nodeId === "expand" &&
        f.ruleId === "QT02",
    ),
  ).toBe(true);
  expect(await stored(page)).toBe(before);
  await page.locator('[data-righttab="properties"]').click();
  await page.locator('[data-prop="name"]').fill("Edited");
  await page.locator('[data-prop="name"]').press("Tab");
  await page.locator('[data-righttab="audit"]').click();
  await expect(page.locator("[data-quality-status]")).toHaveAttribute(
    "data-audit-stale",
    "true",
  );
});

test("isolated size comparison triggers the actual breakpoint and leaves the editable canvas untouched", async ({
  page,
}, info) => {
  await open(page);
  const before = await stored(page);
  await page.locator('[data-node="responsive"]').click();
  const live = page.locator(
    '[data-artboard="first"] [data-node-id="responsive"]',
  );
  await expect(live).toHaveCSS("width", "80px");
  await page.locator("#quality-scope").selectOption("selection");
  await page.locator("#quality-widthMode").selectOption("matrix");
  await run(page);
  const report = await download(page);
  expect(report.context.widthMode).toBe("matrix");
  expect(
    report.coverage.map((c) => [c.width, c.measuredWidth, c.status]),
  ).toEqual([
    [390, 390, "measured"],
    [768, 768, "measured"],
    [1440, 1440, "measured"],
  ]);
  expect(
    report.findings
      .filter((f) => f.ruleId === "QI01")
      .map((f) => [f.width, f.evidence.rect.w]),
  ).toEqual([[390, 36]]);
  await expect(live).toHaveCSS("width", "80px");
  await expect(page.locator("[data-quality-stage]")).toHaveCount(0);
  await expect(page.locator("#preview-width")).toHaveValue("");
  expect(await stored(page)).toBe(before);
  await page.screenshot({ path: info.outputPath("quality-size-matrix.png") });
  await page
    .locator('[data-quality-rule="QI01"][data-quality-width="390"]')
    .click();
  await expect(page.locator("#preview-width")).toHaveValue("390");
  await expect(live).toHaveCSS("width", "36px");
  await expect(page.locator('[data-prop="name"]')).toHaveValue("responsive");
  expect(await stored(page)).toBe(before);
});

test("measured component row and flow controls expose witnesses without changing overrides", async ({
  page,
}, info) => {
  const p = fixture(),
    template = p.boards[1].nodes[0];
  p.boards[0].nodes = [
    {
      ...node("cards", "frame", 10, 10, 700, 120),
      children: [0, 150, 300, 460].map((x, i) => ({
        ...template,
        id: "card" + i,
        x,
        y: i === 3 ? 6 : 0,
      })),
    },
    {
      ...node("actions", "frame", 10, 180, 500, 90),
      layout: { mode: "flex", gap: 8 },
      children: [0, 1, 2].map((i) =>
        node(
          "act" + i,
          "button",
          0,
          0,
          96,
          48,
          { fill: i === 2 ? "#5C4ACF" : "$primary", radius: i === 2 ? 12 : 8 },
          "OK",
        ),
      ),
    },
  ];
  await open(page, p);
  const before = await stored(page);
  await run(page);
  const report = await download(page);
  const layout = report.findings.find((f) => f.ruleId === "QG02");
  expect(layout.nodeId).toBe("card3");
  expect(layout.evidence.differences.map((d) => Math.round(d.deltaPx))).toEqual(
    [10, 6],
  );
  expect(
    report.findings.find((f) => f.ruleId === "QC01").evidence.differences[0],
  ).toMatchObject({ actual: "#5C4ACF", reference: "$primary" });
  expect(report.findings.find((f) => f.ruleId === "QG03").nodeId).toBe("act2");
  await page.locator("#quality-rule").selectOption("QG02");
  await expect(page.locator('[data-quality-rule="QC01"]')).toHaveCount(0);
  const row = page.locator('[data-quality-rule="QG02"]');
  await row.locator("..").locator("summary").click();
  await page.screenshot({ path: info.outputPath("quality-peers.png") });
  await row.click();
  await expect(page.locator('[data-node-id="card3"]')).toHaveClass(
    /is-selected/,
  );
  expect(await stored(page)).toBe(before);
});

test("custom boundaries, isolated theme and control evidence, and mixed script ranges stay read-only", async ({
  page,
}, info) => {
  const p = fixture();
  p.themes = { night: { primary: "#FFFFFF" } };
  const button = p.boards[0].nodes.find((n) => n.id === "responsive");
  button.style.fill = "$primary";
  button.style.color = "#FFFFFF";

  await open(page, p);
  const before = await stored(page);
  const measure = async (mode) => {
    await page.locator("#quality-widthMode").selectOption(mode);
    await run(page);
    const report = await download(page);
    await expect(page.locator("[data-quality-stage]")).toHaveCount(0);
    expect(await stored(page)).toBe(before);
    return report;
  };
  const boundaries = await measure("breakpoints");
  expect(boundaries.coverage.map((c) => c.measuredWidth)).toEqual([
    600, 601, 800,
  ]);
  expect(
    boundaries.findings
      .filter((f) => f.ruleId === "QI01" && f.nodeId === "responsive")
      .map((f) => f.width),
  ).toEqual([600]);
  const type = boundaries.coverage[0].observations.find(
    (o) => o.nodeId === "clip",
  );
  expect(type.glyphFallback).toBe("unverified");
  for (const key of ["cjk", "latin", "number"])
    expect(type.samples[key].fragmentHeightPx).toBeGreaterThan(0);
  const themes = await measure("themes");
  expect(
    themes.findings
      .filter((f) => f.ruleId === "QC02" && f.nodeId === "responsive")
      .map((f) => f.theme),
  ).toEqual(["night"]);
  const states = await measure("states");
  const observed = (state, id) =>
    states.coverage
      .find((c) => c.controlState === state)
      .observations.find((o) => o.nodeId === id);
  expect(observed("focus", "responsive")).toMatchObject({
    outlineWidth: "2px",
    recognizability: "unverified",
  });
  expect(observed("disabled", "responsive").disabled).toBe(true);
  expect(observed("loading", "responsive").beforeWidth).toBe("12px");
  expect(observed("loading", "expand")).toBeUndefined();
  expect(observed("error", "expand").invalid).toBe(true);
  expect(observed("focus", "off")).toBeUndefined();
  expect(
    states.findings.some(
      (f) =>
        f.ruleId === "QC02" &&
        f.nodeId === "responsive" &&
        f.controlState === "focus",
    ),
  ).toBe(true);
  await expect(page.locator("#world [data-df-state]")).toHaveCount(0);
  const evidence = page.locator("[data-quality-observations]");
  await evidence.locator("summary").click();
  await expect(evidence).toContainText("字形回退、状态可识别性未验证");
  await expect(evidence).toContainText("焦点轮廓 solid 2px");
  await expect(evidence).toContainText("片段高");
  expect(observed("focus", "responsive").styleChanges).toContainEqual({
    property: "color",
    before: "rgb(255, 255, 255)",
    after: "rgb(187, 187, 187)",
  });
  await evidence
    .locator(".quality-observation")
    .filter({ hasText: "焦点轮廓 solid 2px" })
    .first()
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("quality-states.png") });
});

test("Chromium records actual platform fonts and glyph counts for the mixed fixture", async ({
  page,
  browserName,
}, info) => {
  test.skip(
    browserName !== "chromium",
    "CSS.getPlatformFontsForNode is a Chromium DevTools method",
  );
  await open(page);
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const session = await page.context().newCDPSession(page);
  try {
    await session.send("DOM.enable");
    await session.send("CSS.enable");
    const { root } = await session.send("DOM.getDocument");
    const { nodeId } = await session.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector: '#world [data-node-id="clip"]',
    });
    const { fonts } = await session.send("CSS.getPlatformFontsForNode", {
      nodeId,
    });
    expect(fonts.some((f) => f.glyphCount > 0 && f.familyName)).toBe(true);
    await fs.writeFile(
      info.outputPath("platform-fonts.json"),
      JSON.stringify(fonts, null, 2),
    );
  } finally {
    await session.detach();
  }
});

for (const name of [
  "Orbit",
  "Studio",
  "Launch",
  "Messages",
  "Kanban",
  "GameHUD",
]) {
  test("read-only quality matrix for " + name, async ({ page }, info) => {
    const p = JSON.parse(
      await fs.readFile(
        new URL("../../examples/" + name + ".project.json", import.meta.url),
        "utf8",
      ),
    );
    await page.goto("/");
    await page.locator("#upload-json").setInputFiles({
      name: name + ".json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(p)),
    });
    await page
      .locator('[data-board="' + p.boards[0].id + '"]')
      .first()
      .click();
    await page.locator('[data-righttab="audit"]').click();
    const before = await stored(page);
    await page.locator("#quality-expansion").check();
    for (const mode of ["matrix", "themes"]) {
      await page.locator("#quality-widthMode").selectOption(mode);
      await run(page);
      const report = await download(page);
      expect(report.context.scenario).toBe("normal-and-text-expansion");
      expect(report.coverage.map((c) => c.measuredWidth)).toEqual(
        mode === "matrix"
          ? [390, 768, 1440]
          : Array(1 + Object.keys(p.themes || {}).length).fill(p.boards[0].w),
      );
      expect(
        report.coverage.every(
          (c) =>
            c.status === "measured" || (c.status === "partial" && c.reason),
        ),
      ).toBeTruthy();
      expect(report.baseHash).toBe(hashProject(JSON.parse(before)));
      await fs.writeFile(
        info.outputPath(name + "-" + mode + ".json"),
        JSON.stringify(report, null, 2),
      );
    }
    expect(await stored(page)).toBe(before);
  });
}

test("locked instance keeps its owner and projected breakpoint source across selection and navigation", async ({
  page,
}) => {
  const p = fixture();
  p.boards[1].nodes[0].locked = true;
  p.components[0].variants[0].root.children[0].responsive = [
    { maxWidth: 550, changes: { w: 28 } },
  ];
  await open(page, p);
  const before = await stored(page);
  await page.locator('[data-board="second"]').click();
  await page.locator("#quality-widthMode").selectOption("breakpoints");
  await run(page);
  const report = await download(page);
  const hits = report.findings.filter(
    (f) =>
      f.nodeId === "instance" &&
      f.sourceId === "sourceButton" &&
      f.ruleId === "QI01",
  );
  expect(hits.find((f) => f.width === 550).provenance).toEqual({
    ownerLocked: true,
    breakpointOrigin: "component",
    activeMaxWidths: [550],
  });
  expect(hits.find((f) => f.width === 551).provenance.activeMaxWidths).toEqual(
    [],
  );
  const item = page
    .locator('[data-quality-rule="QI01"][data-quality-width="550"]')
    .first();
  await expect(item.locator("..")).toContainText("组件源断点");
  await item.click();
  await expect(page.locator("#preview-width")).toHaveValue("550");
  await expect(page.locator('[data-node-id="instance"]')).toHaveClass(
    /is-selected/,
  );
  expect(await stored(page)).toBe(before);
});

test("review one equivalent binding, cancel, approve, recheck and undo without changing the second group", async ({
  page,
}, info) => {
  const p = fixture();
  p.boards[0].nodes = ["alpha", "beta"].map((id, i) => ({
    ...node(id, "frame", 10, 20 + i * 100, 420, 80),
    layout: { mode: "flex", gap: 8 },
    children: [0, 1, 2].map((j) =>
      node(
        id + j,
        "button",
        0,
        0,
        100,
        48,
        { fill: j === 2 ? "#5C4ACF" : "$primary", color: "#FFFFFF" },
        "OK",
      ),
    ),
  }));
  await open(page, p);
  const before = await stored(page);
  await run(page);
  const buttons = page.locator('[data-action="review-quality-fill"]');
  await expect(buttons).toHaveCount(2);
  await buttons.first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("approve-fill.png") });
  const review = async (accept) => {
    const dialog = page.waitForEvent("dialog").then(async (d) => {
      const message = d.message();
      if (accept) await d.accept();
      else await d.dismiss();
      return message;
    });
    await buttons.first().click();
    expect(await dialog).toContain("#alpha2 填充");
  };
  await review(false);
  expect(await stored(page)).toBe(before);
  await expect(buttons).toHaveCount(2);
  await review(true);
  await expect(buttons).toHaveCount(1);
  const after = JSON.parse(await stored(page)),
    expected = JSON.parse(before);
  expected.boards[0].nodes[0].children[2].style.fill = "$primary";
  expected.updatedAt = after.updatedAt;
  expect(after).toEqual(expected);
  const checked = await download(page);
  expect(checked.baseHash).toBe(hashProject(after));
  expect(
    checked.findings.filter((f) => f.ruleId === "QC01").map((f) => f.nodeId),
  ).toEqual(["beta2"]);
  await page.locator("#undo").click();
  expect(await stored(page)).toBe(before);
  await expect(buttons).toHaveCount(0);
  await run(page);
  await expect(buttons).toHaveCount(2);
});
