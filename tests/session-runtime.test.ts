import { describe, expect, it } from "vitest";
import { SessionRuntimeStore } from "../src/renderer/src/sessionRuntime";

describe("session runtime state", () => {
  it("keeps a background turn attached to its original session", () => {
    const runtime = new SessionRuntimeStore();
    runtime.setMessages("session-a", [{ role: "user", text: "任务 A" }]);
    runtime.setMessages("session-b", [{ role: "user", text: "任务 B" }]);

    runtime.setStreaming("session-a", true);
    runtime.appendAssistantText("session-a", "A 的第一段");

    // Switching the visible session must not clear A's live transcript.
    expect(runtime.messages("session-a")).toEqual([
      { role: "user", text: "任务 A" },
      { role: "assistant", text: "A 的第一段" },
    ]);
    expect(runtime.isStreaming("session-a")).toBe(true);
    expect(runtime.messages("session-b")).toEqual([{ role: "user", text: "任务 B" }]);

    runtime.appendAssistantText("session-a", "，继续生成");
    runtime.setStreaming("session-a", false);

    expect(runtime.messages("session-a")[1]?.text).toBe("A 的第一段，继续生成");
    expect(runtime.isStreaming("session-a")).toBe(false);
  });

  it("keeps thinking and answer deltas in the same assistant message", () => {
    const runtime = new SessionRuntimeStore();
    runtime.setMessages("session-a", [
      { role: "user", text: "任务 A" },
      { role: "assistant", text: "" },
    ]);

    runtime.appendAssistantThinking("session-a", "先检查输入");
    runtime.appendAssistantText("session-a", "结果");

    expect(runtime.messages("session-a")[1]).toEqual({
      role: "assistant",
      text: "结果",
      thinking: "先检查输入",
    });
  });

  it("tracks multiple sessions independently", () => {
    const runtime = new SessionRuntimeStore();
    runtime.setStreaming("session-a", true);
    runtime.setStreaming("session-b", true);
    runtime.setStreaming("session-a", false);

    expect(runtime.isStreaming("session-a")).toBe(false);
    expect(runtime.isStreaming("session-b")).toBe(true);
  });
});
