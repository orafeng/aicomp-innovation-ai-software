import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { FONT_STACK } from "../src/core/themes";

const ROOT = path.resolve(__dirname, "..");
const layout = fs.readFileSync(path.join(ROOT, "src/renderer/src/layout.css"), "utf8");
const themes = fs.readFileSync(path.join(ROOT, "src/renderer/src/themes.css"), "utf8");
const message = fs.readFileSync(path.join(ROOT, "src/renderer/src/Message.tsx"), "utf8");
const app = fs.readFileSync(path.join(ROOT, "src/renderer/src/App.tsx"), "utf8");

describe("chat presentation", () => {
  it("puts the user bubble on the right while keeping text readable inside it", () => {
    expect(layout).toMatch(/\.msg\.user\s*\{[^}]*align-items:\s*flex-end/s);
    expect(layout).toMatch(/\.msg\.user\s+\.msg-body\s*\{[^}]*text-align:\s*left/s);
    expect(layout).toMatch(/\.user-body\s*\{[^}]*align-self:\s*flex-end/s);
    expect(layout).toMatch(/\.user-body\s*\{[^}]*background:\s*var\(--ds-bg-(?:tertiary|active)\)/s);
  });

  it("uses a Codex-like system UI font stack with readable CJK fallbacks", () => {
    expect(FONT_STACK.sans).not.toMatch(/YouYuan|幼圆/);
    expect(FONT_STACK.sans).toContain("Segoe UI");
    expect(FONT_STACK.sans).toContain("Microsoft YaHei UI");
    expect(FONT_STACK.sans).toContain("PingFang SC");
    expect(FONT_STACK.sans.endsWith("sans-serif")).toBe(true);
    expect(themes).toContain("--font-sans: -apple-system, BlinkMacSystemFont, \"Segoe UI\"");
  });

  it("puts copy, edit, and fork actions at the bottom of every message", () => {
    expect(message).toContain("复制这条消息");
    expect(message).toContain("复制本轮回答");
    expect(message).toContain("从这里分叉会话");
    expect(message).toContain("编辑这条消息");
    expect(message).toContain("onFork");
    expect(message).toContain("onEdit");
    expect(layout).toMatch(/\.msg-actions\s*\{[^}]*align-self:\s*flex-end/s);
    expect(layout).toContain(".msg-action { width: 44px; height: 44px; }");
    expect(app).toContain("forkSession");
    expect(app).toContain("editMessage");
    expect(app).toContain("forkSession(current.id, index)");
    expect(app).toContain("await send(next, [], branch)");
    expect(app).toMatch(/onFork=\{!streaming \? \(\) => void forkSessionAt\(i \+ 1\)/);
  });
});
