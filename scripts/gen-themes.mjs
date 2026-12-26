#!/usr/bin/env node
/**
 * Generate `themes.css` from `themes.ts`.
 *
 * The palette lives in TypeScript because the picker, the contrast tests and the
 * renderer all read it; the stylesheet has to exist before first paint, so it is
 * generated rather than imported at runtime. One source of truth.
 *
 * The module is imported for real rather than parsed with a regex. It used to be
 * regex-parsed, which broke the moment the palettes stopped being plain object
 * literals: `derive(seed)` is a call, and a regex cannot evaluate one. Importing
 * through a tiny esbuild transform keeps the generator honest — whatever the
 * module actually computes is what gets written.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";


const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Node 24 strips TypeScript types natively, so the module is imported directly.
// The earlier regex parse broke as soon as the palettes stopped being plain object
// literals - derive(seed) is a call, and a regex cannot evaluate one.
const themesPath = path.join(root, "src/core/themes.ts");
const { PALETTES, THEME_OPTIONS } = await import("file:///" + themesPath.replace(/\\/g, "/"));

/** camelCase palette key -> `--ds-*` custom property. */
const VAR = {
  bgPrimary: "--ds-bg-primary",
  bgSidebar: "--ds-bg-sidebar",
  bgSecondary: "--ds-bg-secondary",
  bgTertiary: "--ds-bg-tertiary",
  bgInset: "--ds-bg-inset",
  bgUnder: "--ds-bg-under",
  bgElevated: "--ds-bg-elevated",
  bgElevatedOpaque: "--ds-bg-elevated-opaque",
  bgHover: "--ds-bg-hover",
  bgActive: "--ds-bg-active",
  bgComposer: "--ds-bg-composer",
  bgChip: "--ds-bg-chip",
  textPrimary: "--ds-text-primary",
  textSecondary: "--ds-text-secondary",
  textMuted: "--ds-text-muted",
  textFaint: "--ds-text-faint",
  borderDefault: "--ds-border-default",
  borderSubtle: "--ds-border-subtle",
  borderStrong: "--ds-border-strong",
  tile: "--ds-tile",
  tileHover: "--ds-tile-hover",
  tileDeep: "--ds-tile-deep",
  raised: "--ds-raised",
  raisedShadow: "--ds-raised-shadow",
  accent: "--ds-accent",
  accentHover: "--ds-accent-hover",
  accentSoft: "--ds-accent-soft",
  fieldBg: "--ds-settings-field-bg",
  fieldInsetBg: "--ds-field-inset-bg",
  switchTrackOff: "--ds-switch-track-off",
  switchKnobOff: "--ds-switch-knob-off",
  switchKnobOn: "--ds-switch-knob-on",
  themeToggleTrackNight: "--ds-theme-toggle-track-night",
  themeToggleTrackDay: "--ds-theme-toggle-track-day",
  themeToggleInk: "--ds-theme-toggle-ink",
  themeToggleSunInk: "--ds-theme-toggle-sun-ink",
  themeToggleSunCore: "--ds-theme-toggle-sun-core",
  themeToggleSun: "--ds-theme-toggle-sun",
  themeToggleRing: "--ds-theme-toggle-ring",
  thinkingCodeBg: "--ds-thinking-code-bg",
  codeHeadBg: "--ds-code-head-bg",
  codeHoverBg: "--ds-code-hover-bg",
  scrim: "--ds-scrim",
  modalVeil: "--ds-modal-veil",
  toolRowBg: "--ds-tool-row-bg",
  sendDisabledBg: "--ds-send-disabled-bg",
  sendDisabledFg: "--ds-send-disabled-fg",
  placeholderInk: "--ds-placeholder-ink",
  success: "--ds-success",
  warning: "--ds-warning",
  error: "--ds-error",
  info: "--ds-info",
  purple: "--ds-purple",
  shadowDialog: "--ds-shadow-dialog",
  shadowComposer: "--ds-shadow-composer",
};

function block(selector, palette, indent = "") {
  const lines = Object.entries(VAR)
    .filter(([key]) => palette[key] !== undefined)
    .map(([key, cssVar]) => `${indent}  ${cssVar}: ${palette[key]};`);
  return `${indent}${selector} {\n${lines.join("\n")}\n${indent}}`;
}

/* The invariant scale: type, radius, font ramp, motion. */
const RAMP = `
/* Type, radius and font ramp — identical in both themes. */
:root {
  --font-scale: 1;

  /* Platform UI stack; see FONT_STACK in src/core/themes.ts. */
  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei",
    "PingFang SC", "Noto Sans SC", "MiSans", system-ui, sans-serif;
  --font-mono: ui-monospace, "Cascadia Mono", "Cascadia Code", "SFMono-Regular", Menlo, Monaco,
    Consolas, "Liberation Mono", "Courier New", "Noto Sans SC", monospace;
  --font-display: var(--font-sans);

  --text-3xs: calc(10.5px * var(--font-scale));
  --text-2xs: calc(11px * var(--font-scale));
  --text-xs: calc(11px * var(--font-scale));
  --text-xs-plus: calc(11.5px * var(--font-scale));
  --text-sm: calc(12px * var(--font-scale));
  --text-sm-plus: calc(12.5px * var(--font-scale));
  --text-md: calc(13px * var(--font-scale));
  --text-md-plus: calc(13.5px * var(--font-scale));
  --text-base: calc(14px * var(--font-scale));
  --text-base-plus: calc(15px * var(--font-scale));
  --text-lg: calc(16px * var(--font-scale));
  --text-lg-plus: calc(18px * var(--font-scale));
  --text-xl: calc(20px * var(--font-scale));
  --text-2xl: calc(28px * var(--font-scale));

  --font-weight-normal: 400;
  --font-weight-medium: 500;
  --font-weight-medium-plus: 520;
  --font-weight-strong: 560;
  --font-weight-semibold: 600;

  --leading-none: 1;
  --leading-heading: 1.15;
  --leading-tighter: 1.2;
  --leading-tight: 1.25;
  --leading-compact: 1.3;
  --leading-compact-plus: 1.35;
  --leading-normal: 1.4;
  --leading-body: 1.45;
  --leading-relaxed: 1.5;
  --leading-chat: 1.55;
  --leading-prose: 1.6;
  --leading-row: calc(18px * var(--font-scale));

  --tracking-tighter: -0.03em;
  --tracking-tight: -0.02em;
  --tracking-normal: 0em;
  --tracking-wide: 0.02em;

  --radius-3xs: 4px;
  --radius-2xs: 6px;
  --radius-xs: 8px;
  --radius-sm: 10px;
  --radius-md: 12px;
  --radius-md-plus: 14px;
  --radius-lg: 16px;
  --radius-lg-plus: 18px;
  --radius-xl: 20px;
  --radius-2xl: 24px;
  --radius-full: 9999px;
  --radius-round: 50%;

  /* Chrome geometry, shared by the shell and the panels. */
  --ds-toolbar-height: 46px;
  --ds-control-size: 28px;
  --ds-sidebar-width: clamp(240px, 275px, min(520px, calc(100vw - 320px)));
  --ds-field-height: calc(18px + var(--text-base) * var(--leading-body));
  --ds-composer-radius: var(--radius-xl);
  --ds-chat-max-width: 760px;

  --motion-duration-fast: 150ms;
  --motion-duration-normal: 200ms;
  --motion-duration-slow: 300ms;
  --motion-ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --motion-ease-in: cubic-bezier(0.4, 0, 1, 1);
  --motion-ease-standard: cubic-bezier(0.2, 0, 0, 1);
}`;

// One block per palette. Every concrete theme gets its own selector so the
// inline boot script can set `data-theme` before first paint.
const themeBlocks = Object.keys(PALETTES).map((id) => {
  const scheme = PALETTES[id].scheme;
  // A dark palette must also match `html` for the same reason PI-Web writes
  // both: the boot script sets the attribute on <html>, and a bare
  // `[data-theme]` selector would not beat `:root`.
  const selector =
    scheme === "dark"
      ? `html[data-theme="${id}"], [data-theme="${id}"]`
      : `html[data-theme="${id}"], [data-theme="${id}"]`;
  return block(selector, PALETTES[id]);
});

const out = [
  "/* Generated by scripts/gen-themes.mjs — edit src/core/themes.ts instead. */",
  "",
  RAMP,
  "",
  "/* ---------------------------------------------------------------- themes --- */",
  "",
  ...themeBlocks.flatMap((b) => [b, ""]),
  "/* Before the inline script runs, follow the OS preference. */",
  "@media (prefers-color-scheme: dark) {",
  block(":root:not([data-theme])", PALETTES.dark, "  "),
  "}",
  "",
  "@media (prefers-color-scheme: light) {",
  block(":root:not([data-theme])", PALETTES.light, "  "),
  "}",
  "",
].join("\n");

// Explicit utf8: the default writes raw bytes on some Windows shells, which
// turns every Chinese comment in the output into mojibake.
fs.writeFileSync(path.join(root, "src/renderer/src/themes.css"), out, "utf8");
console.log(`themes.css written, ${Object.keys(PALETTES).length} themes:`, Object.keys(PALETTES).join(", "));
console.log(`picker offers ${THEME_OPTIONS.length} options`);
