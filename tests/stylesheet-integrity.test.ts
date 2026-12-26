import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Stylesheet integrity.
 *
 * layout.css lost whole sections five times during the PI-Web port. Each time the
 * build still succeeded and the tests still passed, because CSS that is missing
 * does not error - it just stops applying. The sidebar went blank, the settings
 * dialog lost its backdrop, and the only signal was a screenshot looking wrong.
 *
 * These assertions are the cheap version of that signal: every section the app
 * depends on must have its rules present, and the braces must balance.
 */

const css = fs.readFileSync(
  path.resolve(__dirname, "../src/renderer/src/layout.css"),
  "utf8",
);
const composer = fs.readFileSync(
  path.resolve(__dirname, "../src/renderer/src/Composer.tsx"),
  "utf8",
);
const sessionTree = fs.readFileSync(
  path.resolve(__dirname, "../src/renderer/src/AgentSessionTree.tsx"),
  "utf8",
);

/** Selectors that must exist for a screen to render at all. */
const REQUIRED = [
  // Shell and sidebar
  ".shell",
  ".sidebar",
  ".sidebar-brand",
  ".sidebar-brand-mark",
  ".sidebar-header",
  ".sidebar-cell",
  ".sidebar-foot",
  // Agent-grouped session tree
  ".agent-tree",
  ".agent-group",
  ".agent-chevron",
  ".session-row",
  // Transcript
  ".markdown",
  ".msg-body",
  ".caret",
  // Composer
  ".composer",
  ".composer-field",
  ".composer-controls",
  ".composer-send",
  // Tool rows
  ".tool-icon",
  ".tool-status-icon",
  // Work panel
  ".workpanel",
  ".workpanel-tabs",
  ".workpanel-tab",
  // Settings dialog
  ".settings-dialog-backdrop",
  ".settings-dialog-surface",
  ".settings-section-tabs",
  ".settings-page",
  // Launch screen
  ".launch",
  ".launch-mark",
  ".launch-loader",
];

describe("stylesheet integrity", () => {
  it("keeps every section the app depends on", () => {
    const missing = REQUIRED.filter((sel) => !css.includes(sel + " {"));
    expect(missing, "missing rules for: " + missing.join(", ")).toEqual([]);
  });

  it("has balanced braces", () => {
    // An unbalanced file usually means a section was spliced badly; the browser
    // then drops everything after the break, silently.
    const open = (css.match(/\{/g) ?? []).length;
    const close = (css.match(/\}/g) ?? []).length;
    expect(open).toBe(close);
  });

  it("contains no replacement characters", () => {
    // A write without an explicit encoding turned Chinese comments into mojibake
    // once already; the file is UTF-8 and must stay that way.
    expect(css.includes("\uFFFD")).toBe(false);
  });

  it("uses the generated tokens rather than hardcoded colours", () => {
    // A raw hex in a component rule is a value that will not follow the theme.
    // The palette itself lives in themes.css, which this file must not duplicate.
    const hex = css.match(/#[0-9a-f]{6}\b/gi) ?? [];
    // rgba() shadows are legitimate; a bare hex fill is not.
    expect(hex.length).toBe(0);
  });

  it("keeps the work panel visible as an overlay at narrower desktop widths", () => {
    expect(css).toContain(".shell.panel-open .workpanel {");
    expect(css).not.toContain(".shell.panel-open .workpanel { display: none; }");
  });
});

describe("transient overlay layout", () => {
  it("raises the session row above later rows while its action menu is open", () => {
    expect(sessionTree).toContain('openActions === session.id ? " menu-open" : ""');
    expect(css).toMatch(/\.session-row\.menu-open\s*\{[^}]*z-index:\s*31/s);
    expect(css).toMatch(/\.session-action-menu\s*\{[^}]*z-index:\s*30/s);
  });

  it("keeps session action labels on separate, readable rows", () => {
    expect(css).toMatch(/\.session-menu-item\s*\{[^}]*display:\s*flex;[^}]*min-height:\s*32px;[^}]*line-height:\s*1\.35;[^}]*white-space:\s*nowrap;/s);
  });

  it("reserves space for the native IME candidate window during composition", () => {
    expect(composer).toContain("onCompositionStartCapture={() => setIsComposing(true)}");
    expect(composer).toContain("onCompositionEndCapture={() => setIsComposing(false)}");
    expect(css).toMatch(/\.composer-field\.is-composing \.composer-editor \[contenteditable\]\s*\{[^}]*min-height:\s*84px;[^}]*padding-bottom:\s*42px;/s);
  });
});

describe("generated tokens", () => {
  const themes = fs.readFileSync(
    path.resolve(__dirname, "../src/renderer/src/themes.css"),
    "utf8",
  );

  it("defines the palette in themes.css, not layout.css", () => {
    expect(themes).toContain("--ds-bg-primary:");
    expect(themes).toContain("--ds-text-primary:");
  });

  it("every --ds token used in layout.css is defined", () => {
    const used = new Set(
      [...css.matchAll(/var\((--ds-[a-z0-9-]+)\)/g)].map((m) => m[1]!),
    );
    const defined = new Set(
      [...themes.matchAll(/(--ds-[a-z0-9-]+)\s*:/g)].map((m) => m[1]!),
    );
    const missing = [...used].filter((t) => !defined.has(t));
    expect(missing, "undefined tokens: " + missing.join(", ")).toEqual([]);
  });
});

describe("theme toggle polish", () => {
  const polish = fs.readFileSync(
    path.resolve(__dirname, "../src/renderer/src/ui-polish.css"),
    "utf8",
  );

  it("uses a theme-aware track and a 44px focusable hit area", () => {
    expect(polish).toContain("background: var(--ds-theme-toggle-track-day)");
    expect(polish).toContain("background: var(--ds-theme-toggle-track-night)");
    expect(polish).toContain("height: 44px");
    expect(polish).toContain(".theme-toggle .checkbox:focus-visible ~ .slider");
  });

  it("keeps animations disabled for reduced-motion users", () => {
    expect(polish).toContain("@media (prefers-reduced-motion: reduce)");
    expect(polish).toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?transition: none !important/);
    expect(polish).not.toMatch(/@media \(prefers-reduced-motion: reduce\)[\s\S]*?transform: none/);
  });
});

describe("restored interface motion", () => {
  const styles = fs.readFileSync(
    path.resolve(__dirname, "../src/renderer/src/styles.css"),
    "utf8",
  );
  const themeHook = fs.readFileSync(
    path.resolve(__dirname, "../src/renderer/src/useTheme.ts"),
    "utf8",
  );

  it("keeps the composer glow and image lightbox entrance animations", () => {
    expect(css).toContain(".composer-box:focus-within > .composer-glow");
    expect(css).toContain("@keyframes composer-glow-spin-halo");
    expect(css).toContain("@keyframes composer-glow-spin-rim");
    expect(css).toContain("@keyframes lightbox-in");
  });

  it("cross-fades palette changes without replacing the toggle transition", () => {
    expect(styles).toContain("html[data-theme-switching]");
    expect(styles).toContain("transition-duration: 280ms");
    expect(themeHook).toContain("const THEME_FADE_MS = 280");
    expect(themeHook).toContain("root.dataset.themeSwitching = \"\"");
  });
});
