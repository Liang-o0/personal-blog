# 官方组件改动记录 / Modifications to upstream components

本仓库基于 [astro-theme-iris](https://github.com/ciiiii/astro-theme-iris)（`astro-pure`）。
凡是改动**上游/官方**代码的地方（`packages/pure/**` 与 `node_modules/astro-pure/**`）都在此登记，
便于日后升级主题时逐条比对、决定是否回滚或上报上游。

> 规则：**只有**官方组件改动登记在这里。自有代码（`src/**`、`public/**`）的改动看 git 提交记录，
> 不写进本表，否则升级主题时表格会变成噪音。

## 改动表

| 日期 | 文件 | 改动内容 | 原因 | 上游是否已同步 |
| ---- | ---- | -------- | ---- | -------------- |
| —    | —    | （暂无） | —    | —              |

## 最近核对

- **2026-11-28 · 分类页文章行「描述角标」**：未改动任何官方组件。新增
  `src/utils/description-badge.ts`、`src/components/badges/DescriptionBadge.astro`、
  `src/assets/styles/description-badge.css`（角标内容 = 文章 `description` 原样映射，
  支持「第12天 / 第1周总结 / 下周预告」等任意标记），修改 4 个自有文件
  （`src/pages/categories/[...category].astro`、`src/pages/categories/index.astro`、
  `src/components/categories/category-browser-overlay.ts`、
  `src/components/categories/CategoryBrowserOverlay.astro`）。
  该功能最初只识别「第…天」（`series-day` 一套），本轮按需求泛化为 description 直映并整体改名。
  特意保持上游 `packages/pure/components/pages/PostPreview.astro` 原样：分类页底部
  「目录树中的全部文章」本来就把 `description` 当正文段落显示，再叠一个角标会让
  标记在同一张卡片里出现两次。
