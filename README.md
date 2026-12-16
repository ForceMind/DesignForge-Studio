# DesignForge Studio · 形界设计工作台

> **v0.2.0-alpha.8 · M1 基础交付增强版**。Local-first、AI-native、Agent-friendly UI Design Studio。第一阶段八项交付已通过基础验收；完整范围见 [验收清单](docs/M1_ACCEPTANCE.md)，增强路线及M2/M3继续推进。

## 运行

安装 Node.js 20+。本轮M1在 `codex/m1-editor-foundation` 分支（[PR #1](https://github.com/ForceMind/DesignForge-Studio/pull/1)），新克隆请直接选择该分支：

```bash
git clone --branch codex/m1-editor-foundation https://github.com/ForceMind/DesignForge-Studio.git
cd DesignForge-Studio
npm start
```

打开 **http://127.0.0.1:4173/**。编辑器运行时零依赖、无需模型密钥，服务只监听当前电脑的 loopback 地址。没有自动部署。

需要运行开发检查时：

```bash
npm ci
npm test
npx playwright install --with-deps
npm run test:browser
npm run format:check
```

## 本轮可用能力

- **简报与 Agent 上下文**：产品、受众、主要行动、证据与保留限制随工程保存；可选创作方向和内容大纲不改现有字族/Tokens。缺证据明确提示；UI/CLI导出当前范围的只读结构与baseHash，不含资源二进制、不调用模型。
- **原生素材精选**：12个原创可编辑AST配方，按钮/输入框/卡片分类、多词搜索、4项分页、sandbox+CSP本地预览；一键插入关联实例，保留手工改过的定义。见[创作流程](docs/CREATIVE_WORKFLOW.md)与[Starters.library.json](examples/Starters.library.json)。
- **控件交互状态**：Hover/Active/Focus/Error/Disabled/Loading的颜色/透明度覆盖，默认/强制预览；禁用、加载、输入错误的原生标志。支持实例继承、Token别名、库导出及局部历史；键盘焦点可见、尊重reduced-motion。输入仍是原型只读控件，没有业务请求或事件状态机。

- **真实图层树**：Frame / Group 嵌套、展开折叠、父容器调整，图层、画布与属性面板同步。原 v1 平铺工程直接打开，不转换、不丢字段。
- **原生布局**：Inspector 显示当前图层实际布局尺寸，区分参考W/H与Fill/Hug结果，随预览、缩放和异步布局更新。Flex / Grid、方向、间距、内边距、对齐、列数，固定/填充/内容撑开尺寸；父相对位置、五类约束和按画板宽度生效的断点覆盖。预览宽度独立于工程尺寸，Inspector 提供本节点断点范围条、当前预览游标、任意受支持宽度输入、修改范围切换与逐字段恢复继承。
- **组件库**：创建/重命名/复制组件与变体、查看实例引用数；禁止删除仍被引用的组件/变体、最后一个变体或锁定源。创建保留源图层身份的普通画板副本，使用现有编辑器修改后更新指定变体；保留实例自定义内容，不兼容更新原子拒绝。副本会保存和导出，可按需删除。叶子根组件保留按钮等类型、文字及解除关联后的可编辑语义；定义内暂不支持嵌套实例。
- **设计系统包**：本地导出/导入 Token、主题、组件和引用资源；冲突拒绝，命名空间隔离，支持不同字体的库复用，保留当前画板与实例。示例 [Studio.library.json](examples/Studio.library.json)。
- **富文本与字体**：在文字框选择字符应用颜色/字号/字重/斜体/下划线/删除线，普通内容编辑保留未改片段格式；Unicode 字素保护。支持节点字体、字体 Token、行高和本地字体资源。
- **设计系统**：颜色及数值 Token、自定义键、别名与循环检测、语义主题、字体与圆角引用。编辑器明暗模式独立于项目主题。
- **标尺与参考线**：相对当前画板的自适应刻度；从标尺拖出参考线、数值编辑、隐藏/锁定、方向键微调，拖出画板删除。参考线随 JSON 保存、可撤销，支持嵌套图层移动吸附；Shift+R 显示/隐藏标尺与线，Alt 暂停吸附。不会写入 HTML 导出。
- **编辑操作**：空白拖动框选、Shift 增选、六向对齐、同父级图层水平/垂直等距分布、组合/解组、整棵子树复制、排序、删除、方向键、拖动；8px 网格和边缘/中心吸附（Alt 暂停）。同父级自由布局的多选图层可整体调整盒子与间隙，单选图层提供尺寸拖拽，Shift 等比、自由布局 Alt 中心缩放，Esc/取消回滚，松手只提交一次。自由布局编辑与 Auto Layout 的位置管理分开。
- **布局排序**：Flex 行/列、换行与 Grid 内直接拖动单选图层，插入线提示同父级位置；支持前后移位按钮、Alt + 方向键。松手一次提交，Esc/指针取消/失焦/拖出父容器回滚，顺序在所有断点共用，组件实例保持关联。
- **本地资源**：PNG/JPEG/WebP/GIF、受限 SVG、WOFF/WOFF2/TTF；内嵌项目及 HTML 导出，无外链请求。单资源编码后最多 512 KB，总计 1 MB。SVG 拒绝脚本、外部引用、HTML、CSS、实体与未知标签/属性。
- **保存与恢复**：当前项目自动保存、最多 8 个旧快照（并受总大小预算约束）、损坏存档回退、手动选择备份恢复、最多35份会话快照（含当前版本，至多34步Undo，并受序列化字符预算约束）。JSON/HTML/ZIP 原有导出保留。
- **节点历史**：查看当前或已删除图层的会话修订，预览字段差异并选择性撤回。保留后来修改的其他字段；冲突、锁定、资源失效或 ID 碰撞拒绝覆盖。支持受保护的删除恢复、批注恢复和父容器子层排序恢复；可展开完整值和下载只读差异报告，查看文字不会误切换撤回勾选。
- **整页断点**：画板右下角“断点”汇总嵌套图层与组件源定义，支持搜索、分页、预览、定位编辑及 JSON 来源报告；实例投影始终定位到实际实例。
- **Agent Patch**：保持 `designforge.patch` v1、必需 baseHash、字段白名单、原子应用与人工确认；扩展嵌套操作、受限布局编辑和移动节点，Diff 显示父级/顺序变化。
- **示例**：原 Orbit 三画板 170 节点保持不变；新增 Studio 响应式双画板、Settings、Kanban、Messages、Pricing、SignIn、Storefront、Files、横竖屏游戏 HUD 及Launch创作/素材双画板共 11 个M1工程（连原Orbit共12份）。顶部菜单可打开，打开操作可撤销。

## 实际验证

CI 分开运行 Node 测试，以及 Chrome、Playwright Firefox/WebKit 三套真实引擎测试；截图/失败追踪和实际版本保存在 `browser-evidence-<engine>` artifact（保留14天）。测试覆盖嵌套编辑、撤销/重做、保存回读、组件变体、资源导入、鼠标拖动、响应式导出及原 M0 回归。[CI run53](https://github.com/ForceMind/DesignForge-Studio/actions/runs/40199977270) 中221项Node、Chrome144项、Firefox138项、WebKit138项全部通过；后两者各跳过6项Chrome专属像素检查；最新结果及已知边界见 [验证记录](docs/VALIDATION.md) 和 [已知问题](docs/KNOWN_ISSUES.md)。

检查面板可运行实际DOM几何检查及约+30%文字膨胀预检（离屏副本，不改原稿），报告可导出并标记过期。

已加入5张经过人工查看的Chrome/Linux像素基准和差异检出对照；正常CI禁止自动更新。它不是完整WCAG认证、AI视觉审查或原生Safari/真实触屏设备验收。

「检查 → 本地设计质量」可按选区、画板或项目运行当前视图测量，筛选、定位并下载可审阅的只读报告。见[规则、证据与检测边界](docs/QUALITY_REPORT.md)。

## 真实浏览器截图

alpha.8原始截图：[浅色素材](docs/screenshots/m1-starter-gallery.png) · [深色素材](docs/screenshots/m1-starter-gallery-dark.png) · [WebKit状态编辑](docs/screenshots/m1-interaction-states-webkit.png) · [设计简报](docs/screenshots/m1-design-brief.png) · [Launch桌面](docs/screenshots/m1-launch-desktop.png) · [Launch移动](docs/screenshots/m1-launch-mobile.png) · [组件工作台](docs/screenshots/m1-starter-workshop.png) · [Firefox移动素材](docs/screenshots/m1-starter-workshop-mobile-firefox.png)。全部从run53下载并实际查看，原图未编辑；[来源/哈希清单](docs/evidence/alpha8-browser.json)。

![深色设计工作台](tests/browser/visual-baselines.spec.mjs-snapshots/workbench-dark-chromium-linux.png)

[组件管理/源副本](docs/screenshots/m1-component-management.png) · [实测尺寸](docs/screenshots/m1-inspector-measurements.png) · [完整历史差异](docs/screenshots/m1-history-full-review.png) · [节点历史](docs/screenshots/m1-node-history.png) · [整页断点](docs/screenshots/m1-board-breakpoints.png) · [布局拖动排序](docs/screenshots/m1-flow-reorder.png) · [断点总览](docs/screenshots/m1-breakpoint-overview.png) · [富文本](docs/screenshots/m1-richtext.png) · [多选缩放](docs/screenshots/m1-multiresize.png) · [设计系统包](docs/screenshots/m1-library.png) · [浏览器检测](docs/screenshots/m1-audit-final.png) · [文字膨胀预检](docs/screenshots/m1-text-expansion.png) · [浅色参考线](docs/screenshots/m1-guides-light.png) · [深色参考线](docs/screenshots/m1-guides-dark.png) · [等距分布](docs/screenshots/m1-distribution.png) · [尺寸手柄](docs/screenshots/m1-resize.png) · [断点编辑](docs/screenshots/m1-breakpoints.png) · [框选](docs/screenshots/m1-marquee.png) · [1024px 编辑器](docs/screenshots/editor-1024.png) · [390px 响应式导出](docs/screenshots/studio-mobile.png) · [验收范围及限制](docs/VALIDATION.md)

## 使用 Agent

填写可选项目简报 → 插入/编辑原生素材与状态 → 选中元素 → Agent 面板填写要求 → 复制指令并提供最新 JSON → 导入 Patch → 查看差异摘要 → 人工批准。没有内置模型调用。仓库附带跨 Agent 的 `skills/designforge/SKILL.md`。

```bash
node tools/forge.mjs validate examples/Studio.project.json
node tools/forge.mjs audit examples/Studio.project.json
node tools/forge.mjs context examples/Launch.project.json landing launchPrimaryAction
node tools/forge.mjs export examples/Studio.project.json ./output-studio
node tools/forge.mjs apply examples/Orbit.project.json examples/Rename-revenue.patch.json --out revised.project.json
```

`apply` 输出文件必须不存在，禁止原文件、已存在文件或符号链接别名覆盖。协议和坐标语义见 [PATCH_PROTOCOL](docs/PATCH_PROTOCOL.md)。

## 尚未完成

当前节点历史限受预算约束的当前会话，不跨刷新；嵌套组件实例、独立组件定义编辑视图与跨项目在线库版本同步仍待补齐（已有普通源副本编辑及显式更新流程）；多选缩放限同父级基础样式，Flow/断点模式会明确拒绝。当前导出为静态 HTML/CSS。自然语言生成、BYOK 模型、截图/HTML 重构和可视化审批属于 M2；React/Vue、交互原型与完整自动化视觉质量闭环属于 M3。不要把本版当作完整 Figma 替代品。

## 工程与许可

`src/core.mjs` 协议/渲染/补丁，`tree.mjs` 树编辑，`geometry.mjs` 尺寸/框选/分布/吸附，`guides.mjs` 参考线数据/刻度，`flow-layout.mjs` 实测插入目标/同父排序，`breakpoint-overview.mjs` 本节点范围总览，`responsive.mjs` 断点继承，`viewport.mjs` DOM 测量/预览，`assets.mjs` 资源边界，`storage.mjs` 本地恢复，`node-history.mjs` 局部撤回与冲突检查，`board-breakpoints.mjs` 全页来源聚合，`component-library.mjs` 组件/变体管理及源副本；`interaction-states.mjs` 状态模型/CSS，`state-inspector.mjs` 状态编辑，`starter-gallery.mjs` 原生素材，`design-brief.mjs` 简报/只读上下文，`brief-inspector.mjs` 简报UI；`app.mjs`/`app.css` 工作台，`tools/` CLI/开发服务器，`tests/` 单元与浏览器测试，`examples/` 可编辑项目。

原创代码 MIT。两条用户参考的来源与取舍见[研究记录](docs/RESEARCH.md)，相关MIT归属保留于[THIRD_PARTY_NOTICES](THIRD_PARTY_NOTICES.md)。独立实现，没有复制 BaoCut 受限源码或品牌资源，不是 BaoCut / Anthropic 官方产品。研究来源和许可说明见 [RESEARCH](docs/RESEARCH.md)。

浏览器存储和备份均不替代文件备份；清理站点数据仍会丢失浏览器内项目，请保留 JSON 导出。超出存储额度时明确提示手动保存，不清空旧存档腾空间。

## 浏览器与像素回归

同一套交互用例在三个引擎执行。Linux WebKit不等于原生Safari或iOS真机。像素基准仅针对Chrome/Linux、同一字体/环境；覆盖Studio在390/768/1440px的浏览器视口和明暗工作台。比较阈值为0.1%像素、默认颜色阈值0.2；一个对照用例先匹配原图，再制造12px偏移并要求检出差异。它不自动判断审美或所有无障碍规则。

正常CI使用`updateSnapshots: none`；维护者需要在相同环境显式运行`npx playwright test visual-baselines --update-snapshots`，查看原始PNG后提交基准。不能用自动重写基准掩盖回归。


## 新增研发需求：设计质量引擎与智能精修（分阶段实现）

已将设计细节规范、中文排版、模板化风险提示、可解释 UI 质量审计、逐项审批的 Auto Polish 纳入后续阶段。

- [完整产品需求 · Design Quality Engine + Auto Polish](docs/DESIGN_QUALITY_PRD.md)
- [P0–P3 实施与验收清单](docs/DESIGN_QUALITY_BACKLOG.md)
- [分阶段路线图](docs/ROADMAP.md)

本地质量检查已支持同类比较、断点边界、主题与控件状态采样。实际覆盖和未验证项见[质量报告](docs/QUALITY_REPORT.md)。现有主题等色的填充可逐项审批绑定到已有 Token。模型驱动的自动精修仍未交付。
