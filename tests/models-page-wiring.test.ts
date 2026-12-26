import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..", "src", "renderer", "src");
const read = (name: string) => fs.readFileSync(path.join(root, name), "utf8");

/**
 * The model page writes through on every change, so the order of onChange and
 * onSave is observable behaviour, not an implementation detail.
 */

describe("channel page wiring", () => {
  const models = read("ModelsConfig.tsx");
  const settings = read("Settings.tsx");

  it("saves the list it is about to show with a valid default channel", () => {
    // onChange is setState: it has not committed when onSave runs, so a plain
    // onSave() would persist the previous list and silently drop the change the
    // user just made.
    expect(models).toContain("onSave(updated)");
    expect(models).not.toMatch(/onSave\(\);/);
    expect(settings).toMatch(/function saveChannels\(override\?: ChannelRow\[\]\)/);
    expect(settings).toContain("channels: nextChannels");
    expect(settings).toContain("activeChannelId: nextActiveChannelId");
    expect(settings).toContain("nextChannels[0]?.id ?? null");
  });

  it("has no list/detail split left", () => {
    // The page is a card list with a dialog now. A leftover split view would mean
    // two layouts rendering the same state.
    expect(models).not.toContain("ConfigSplitView");
    expect(models).toContain("mdl-card");
  });

  it("hides the preset picker once a preset is chosen", () => {
    // Switching preset on an existing channel would rewrite its base url and
    // protocol under the user, discarding edits they had already made.
    expect(models).toContain('editing === "new" && !draft');
  });

  it("shows only common and custom channels when adding a model", () => {
    expect(models).toContain('aria-label="常见渠道和自定义渠道"');
    expect(models).not.toContain("mdl-pi-provider-disclosure");
    expect(models).not.toContain("matchingProviders.map");
    expect(models).not.toContain("startAddPi");
    expect(models).not.toContain("渠道来源");
    expect(models).toContain("自定义");
    expect(models).toContain("{draft && (");
  });

  it("uses a theme-matched keyboard-operable picker instead of native selects", () => {
    expect(models).toContain('role="combobox"');
    expect(models).toContain('role="listbox"');
    expect(models).toContain("aria-activedescendant");
    expect(models).not.toContain("<select");
  });

  it("uses an explicit expandable model picker for fetched models and keeps free-form input", () => {
    expect(models).toContain("function ModelCombobox(");
    expect(models).toContain("<ModelCombobox");
    expect(models).toContain('aria-label={open ? "收起模型列表" : "展开模型列表"}');
    expect(models).toContain("onChange={(event) => {");
    expect(models).not.toContain("<datalist");
  });

  it("uses the global default and per-conversation selection, not agent pins", () => {
    const app = read("App.tsx");
    expect(models).not.toContain("哪些助手用这个渠道");
    expect(models).toContain("mdl-action-default");
    expect(app).not.toContain("agentChannels");
    expect(app).toContain("if (sessionChannel && channels.some((c) => c.id === sessionChannel)) return sessionChannel");
    expect(app).toContain("return channels.some((c) => c.id === activeChannelId) ? activeChannelId : null");
  });

  it("configures the context length in the model dialog only", () => {
    const app = read("App.tsx");
    expect(models).toContain('aria-label="新会话默认上下文"');
    expect(settings).toContain("defaultContextWindow={defaultContextWindow}");
    // The composer used to carry the same control; it now belongs to settings.
    expect(app).not.toContain("onPickContextWindow");
  });

  it("waits for save before fetching models and shows the result", () => {
    expect(settings).toContain("return result;");
    expect(settings).toContain("onSave={(override) => saveChannels(override)}");
    expect(models).toContain("if (!(await onSave(updated)))");
    expect(models).toContain("mdl-model-notice");
    expect(models).toContain("mdl-save-error");
  });

  it("loads saved channels before auxiliary model status and distinguishes loading from empty", () => {
    const refresh = settings.slice(settings.indexOf("function refresh(): Promise<void>"), settings.indexOf("async function saveKeyWith("));
    expect(refresh.indexOf("const s = await window.unix.settings()")).toBeGreaterThanOrEqual(0);
    expect(refresh.indexOf("setChannels((s.channels ?? []) as ChannelRow[])")).toBeLessThan(refresh.indexOf("Promise.allSettled"));
    expect(settings).toContain("channelsLoading={channelsLoading}");
    expect(settings).toContain("channelsLoadError={channelsLoadError}");
    expect(settings).toContain("onRetryLoad={() => void refresh().catch(() => {})}");
    expect(models).toContain("正在加载已保存的渠道");
    expect(models).toContain("channelsLoadError");
    expect(refresh).not.toContain("throw error;");
    expect(settings).toContain("refreshInFlightRef");
    expect(settings).toContain("if (refreshInFlightRef.current) return refreshInFlightRef.current");
    expect(settings).toContain('if (s.id === "models" && section !== "models" && !channelsLoading && !busy)');
    expect(models).toContain("disabled={busy || channelsLoading || Boolean(channelsLoadError)}");
  });
});

describe("agent sidebar wiring", () => {
  const tree = read("AgentSessionTree.tsx");
  const app = read("App.tsx");

  it("offers a new conversation action for each agent and creates it in that agent", () => {
    expect(tree).toContain("onClick={() => onNew(agent.id)}");
    expect(tree).not.toContain("{isActiveAgent && (");
    expect(app).toContain("async (agentId = activeId)");
    expect(app).toContain("createSession(agentId, workspace ?? \"\")");
  });

  it("keeps workspace selection compact and removes the duplicate top-level new button", () => {
    expect(app).toContain('className="sidebar-workspace"');
    expect(app).not.toContain('className="sidebar-cell sidebar-new"');
    expect(app).toContain("workspace.split(/[\\\\/]/)");
  });
});
