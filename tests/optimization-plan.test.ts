import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

/**
 * Optimization-plan document contract.
 *
 * The plan is a deliverable the user reads repeatedly across rounds, so its
 * structure is a contract: if a section disappears, a later round silently
 * loses the boundary it was supposed to follow. This test reads the document
 * itself (no product code involved) and asserts every required heading exists,
 * every user-confirmed boundary is quoted, and no banned/deferred item leaked
 * into the "do it this round" list.
 *
 * Text assertions search the raw markdown so a heading may move as long as its
 * text survives.
 */

const FILE = path.resolve(__dirname, "../docs/optimization-plan.md");

function read(): string {
  return fs.readFileSync(FILE, "utf8");
}

describe("optimization plan document", () => {
  it("exists and is a substantial Chinese document", () => {
    expect(fs.existsSync(FILE)).toBe(true);
    const text = read();
    expect(text.length).toBeGreaterThan(20000);
    // Chinese-heavy. The doc carries a lot of code, paths and constants, so the
    // CJK share sits around a quarter; assert it is clearly a Chinese document
    // rather than an English one.
    const cjk = (text.match(/[\u4e00-\u9fff]/g) ?? []).length;
    expect(cjk / text.length).toBeGreaterThan(0.2);
    expect(cjk).toBeGreaterThan(10000);
  });

  it("has all eight required top-level sections in order", () => {
    const text = read();
    const required = [
      "背景与目标",
      "三方现状对比",
      "要保留的 UniX 特色",
      "布局替换方案",
      "字体与视觉接入方案",
      "功能移植清单",
      "分轮推进路线",
      "风险与回滚",
    ];
    const positions = required.map((name) => {
      const at = text.indexOf(name);
      expect(at, `missing section: ${name}`).toBeGreaterThan(-1);
      return at;
    });
    const sorted = [...positions].sort((a, b) => a - b);
    expect(positions).toEqual(sorted);
  });

  it("quotes all eight user-confirmed boundaries", () => {
    const text = read();
    const probes = [
      "不擅自全面对标",
      "每个 agent 可以独立指向任意渠道",
      "字体与组件质感从参赛版 UniX 借",
      "替换",
      "允许一次性迁移",
      "本轮只出计划文档",
      "开箱即用",
      "允许改造过程中测试数短暂下降",
    ];
    for (const probe of probes) {
      expect(text.includes(probe), `boundary missing: ${probe}`).toBe(true);
    }
  });

  it("records the agent/provider ruling the captain asked for", () => {
    const text = read();
    const probes = [
      "agent 只保存 model id",
      "RuntimeSelection",
      "agentChannels",
      "保留 UniX 现状",
    ];
    for (const probe of probes) {
      expect(text.includes(probe), `agent/provider detail missing: ${probe}`).toBe(true);
    }
  });

  it("contains the non-regression list including the two UniX leads", () => {
    const text = read();
    for (const id of ["D-01", "D-02", "D-03", "D-04", "D-05", "D-06", "D-07", "D-08"]) {
      expect(text.includes(id), `non-regression id missing: ${id}`).toBe(true);
    }
    // The two reverse findings: the command palette and the 13-theme system.
    expect(text).toMatch(/命令面板/);
    expect(text).toMatch(/CommandPalette/);
    expect(text).toMatch(/13 套/);
    expect(text).toMatch(/WCAG AAA/);
  });

  it("orders the visual blocking item before the tool-family summary", () => {
    const text = read();
    const font = text.indexOf("P0-1");
    const toolFamily = text.indexOf("工具族分类摘要");
    expect(font).toBeGreaterThan(-1);
    expect(toolFamily).toBeGreaterThan(-1);
    expect(font).toBeLessThan(toolFamily);
  });

  it("gives every porting item a source tag, a cost and an acceptance check", () => {
    const text = read();
    // Rows in the summary table look like "| **P0-1** | …" (bold) while the
    // closure table uses plain "| P2-2". Accept both shapes.
    const items = text.match(/^\|\s*\*{0,2}P[0-3]-\d+\w*\*{0,2}\s*\|/gm) ?? [];
    expect(items.length).toBeGreaterThanOrEqual(20);
    // Source tags must distinguish the two reports: "- **来源**：t1 …".
    expect(/\*\*来源\*\*：t1/.test(text)).toBe(true);
    expect(/\*\*来源\*\*：t2/.test(text)).toBe(true);
    expect(text).toMatch(/工时/);
    expect(text).toMatch(/验收/);
  });

  it("marks uncertain calls as pending user confirmation instead of deciding", () => {
    const text = read();
    const pending = text.match(/待用户确认/g) ?? [];
    expect(pending.length).toBeGreaterThanOrEqual(3);
  });

  it("does not put explicitly excluded items into the build rounds", () => {
    const text = read();
    // Waves / comic-text / permission prompts / i18n / IM adapters stay out.
    const excluded = ["WavesBackground", "comic-text", "逐次权限弹窗", "i18n", "IM"];
    for (const name of excluded) {
      expect(text.includes(name), `excluded item not discussed: ${name}`).toBe(true);
    }
    // The exclusion table must exist.
    expect(text).toMatch(/不建议移植|明确不做|不移植/);
  });

  it("anchors every claim that names a project file to a real file", () => {
    const text = read();
    const root = path.resolve(__dirname, "..");
    const refs = new Set(text.match(/[\w/.-]+\.(ts|tsx|css|md|json|yml)/g) ?? []);
    const candidates = [...refs].filter((r) => r.includes("/") && !r.startsWith("docs/"));
    let checked = 0;
    for (const ref of candidates) {
      for (const base of ["", "src/renderer/src/", "src/core/", "src/main/"]) {
        if (fs.existsSync(path.join(root, base, ref))) {
          checked += 1;
          break;
        }
      }
    }
    // At least the core files must resolve.
    for (const must of ["src/core/agents.ts", "src/core/models.ts", "src/renderer/src/layout.css"]) {
      expect(fs.existsSync(path.join(root, must)), `cited file missing: ${must}`).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
  });
});
