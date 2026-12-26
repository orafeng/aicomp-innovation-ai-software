import type { StoredMessage } from "../../core/sessionTypes";

type MessageUpdater = (messages: StoredMessage[]) => StoredMessage[];

type RuntimeEntry = {
  messages: StoredMessage[];
  streaming: boolean;
};

/**
 * Volatile renderer state for turns that have not been fully persisted yet.
 *
 * The main process owns the durable transcript, but a provider can keep
 * streaming while the user is looking at another conversation. Keeping this
 * small per-session cache prevents a session switch from dropping that live
 * assistant message from the UI.
 */
export class SessionRuntimeStore {
  private readonly entries = new Map<string, RuntimeEntry>();

  private entry(sessionId: string): RuntimeEntry {
    const existing = this.entries.get(sessionId);
    if (existing) return existing;
    const created: RuntimeEntry = { messages: [], streaming: false };
    this.entries.set(sessionId, created);
    return created;
  }

  messages(sessionId: string): StoredMessage[] {
    return this.entry(sessionId).messages;
  }

  setMessages(sessionId: string, messages: StoredMessage[]): StoredMessage[] {
    const next = messages.map((message) => ({
      ...message,
      ...(message.artifacts ? { artifacts: [...message.artifacts] } : {}),
    }));
    this.entry(sessionId).messages = next;
    return next;
  }

  updateMessages(sessionId: string, updater: MessageUpdater): StoredMessage[] {
    return this.setMessages(sessionId, updater(this.messages(sessionId)));
  }

  appendAssistantText(sessionId: string, chunk: string): StoredMessage[] {
    return this.updateMessages(sessionId, (messages) => {
      const next = [...messages];
      const last = next[next.length - 1];
      if (last?.role === "assistant") {
        next[next.length - 1] = { ...last, text: last.text + chunk };
      } else {
        next.push({ role: "assistant", text: chunk });
      }
      return next;
    });
  }

  appendAssistantThinking(sessionId: string, chunk: string): StoredMessage[] {
    return this.updateMessages(sessionId, (messages) => {
      const next = [...messages];
      const last = next[next.length - 1];
      if (last?.role === "assistant") {
        next[next.length - 1] = { ...last, thinking: (last.thinking ?? "") + chunk };
      } else {
        next.push({ role: "assistant", text: "", thinking: chunk });
      }
      return next;
    });
  }

  setStreaming(sessionId: string, streaming: boolean): void {
    this.entry(sessionId).streaming = streaming;
  }

  isStreaming(sessionId: string): boolean {
    return this.entry(sessionId).streaming;
  }

  delete(sessionId: string): void {
    this.entries.delete(sessionId);
  }
}
