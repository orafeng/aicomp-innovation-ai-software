import { memo, useState } from "react";
import MarkdownBody from "./MarkdownBody";
import ThinkingBlock from "./ThinkingBlock";
import TurnProcess from "./TurnProcess";
import GeneratedArtifactCard from "./GeneratedArtifactCard";
import { CheckIcon, PencilIcon } from "./Icons";
import type { ToolCallState } from "./ToolCall";
import type { StoredMessage } from "./env";

/**
 * One transcript entry.
 *
 * The assistant reply is Markdown, so it is rendered rather than shown raw —
 * a model that answers with a table or a code block is unreadable otherwise.
 * User turns stay plain text on purpose: echoing the user's own Markdown back at
 * them as formatted output makes it hard to see what was actually sent.
 *
 * Actions sit below the message, matching the dense transcript controls used by
 * the desktop clients this app is modeled after. They stay visible on touch
 * screens and are still reachable by keyboard without relying on hover.
 */

function CopyIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="8" y="8" width="11" height="11" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </svg>
  );
}

function ForkIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="5" r="2" />
      <circle cx="18" cy="19" r="2" />
      <circle cx="18" cy="5" r="2" />
      <path d="M8 5h4a6 6 0 0 1 6 6v6M8 5h2a8 8 0 0 1 8 8" />
    </svg>
  );
}

function RetryIcon({ size = 13 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 11a8 8 0 1 0 1 5" />
      <path d="M20 5v6h-6" />
    </svg>
  );
}

function editablePrompt(text: string): string {
  return text.replace(/\n\n【已添加资料】[\s\S]*$/, "");
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="msg-action"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1400);
        } catch {
          // Clipboard may be denied; the button simply does nothing.
        }
      }}
      title={label}
      aria-label={copied ? "已复制" : label}
    >
      {copied ? <CheckIcon size={13} /> : <CopyIcon />}
    </button>
  );
}

function Message({
  message,
  workspace,
  index,
  streaming,
  toolCalls,
  canRegenerate,
  onRegenerate,
  onEdit,
  onFork,
}: {
  message: StoredMessage;
  workspace?: string;
  /** Stable position, used as the minimap anchor id. */
  index: number;
  streaming?: boolean;
  toolCalls?: ToolCallState[];
  canRegenerate?: boolean;
  onRegenerate?: () => void;
  onEdit?: (next: string) => void;
  onFork?: () => void;
}) {
  const isUser = message.role === "user";
  const anchorId = `msg-${index}`;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(message.text);

  return (
    <article
      className={`msg ${message.role}`}
      id={anchorId}
      // The minimap reads these; only user prompts become anchors, because the
      // rail is meant to answer "where did I ask that".
      data-anchor-id={isUser ? anchorId : undefined}
      data-anchor-label={isUser ? message.text : undefined}
    >
      <header className="msg-head">
        <span className="msg-role">{isUser ? "你" : message.role === "tool" ? "工具" : "UniX"}</span>
      </header>

      {isUser ? (
        editing ? (
          <div className="msg-edit">
            <textarea
              value={draft}
              autoFocus
              rows={Math.min(8, draft.split("\n").length + 1)}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setEditing(false);
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  const next = draft.trim();
                  if (next) {
                    onEdit?.(next);
                    setEditing(false);
                  }
                }
              }}
            />
            <div className="msg-edit-actions">
              <button
                className="ghost-btn"
                onClick={() => {
                  const next = draft.trim();
                  if (next) {
                    onEdit?.(next);
                    setEditing(false);
                  }
                }}
                disabled={!draft.trim()}
              >
                重发
              </button>
              <button className="ghost-btn" onClick={() => setEditing(false)}>取消</button>
            </div>
          </div>
        ) : (
          <div className="msg-body user-body">{message.text}</div>
        )
      ) : (
        <>
          {toolCalls && toolCalls.length > 0 && (
            <TurnProcess calls={toolCalls} streaming={streaming} workspace={workspace} />
          )}

          {(message.thinking?.trim() || (streaming && !message.text.trim())) && (
            <ThinkingBlock content={message.thinking ?? ""} active={Boolean(streaming)} />
          )}
          {(message.text.trim() || !streaming) && (
            <div className="msg-body">
              <MarkdownBody text={message.text} streaming={streaming} />
              {streaming && <span className="caret" aria-hidden="true" />}
            </div>
          )}
          {!streaming && (message.usage || message.usageStatus === "not_reported") && (
            <div className="msg-usage" title="显示模型接口返回的用量；没有用量记录时不会推定为零。">
              {message.usage ? (
                <>
                  <span>输入 {message.usage.input.toLocaleString()}</span>
                  <span>输出 {message.usage.output.toLocaleString()}</span>
                  <span>缓存读取 {message.usage.cacheRead.toLocaleString()}</span>
                  {message.usage.cacheWrite > 0 && <span>缓存写入 {message.usage.cacheWrite.toLocaleString()}</span>}
                </>
              ) : <span>接口未返回用量</span>}
            </div>
          )}
          {!streaming && message.artifacts?.length ? (
            <div className="generated-artifacts" aria-label="生成的文件">
              {message.artifacts.map((artifact) => (
                <GeneratedArtifactCard key={`${artifact.source ?? "generated"}:${artifact.path}`} artifact={artifact} workspace={workspace} />
              ))}
            </div>
          ) : null}
        </>
      )}

      {!streaming && !editing && message.role !== "tool" && (
        <footer className="msg-actions" aria-label="消息操作">
          <CopyButton text={message.text} label={isUser ? "复制这条消息" : "复制本轮回答"} />
          {onFork && (
            <button
              type="button"
              className="msg-action"
              onClick={onFork}
              title="从这里分叉会话"
              aria-label="从这里分叉会话"
            >
              <ForkIcon />
            </button>
          )}
          {isUser && onEdit && (
            <button
              type="button"
              className="msg-action"
              onClick={() => {
                setDraft(editablePrompt(message.text));
                setEditing(true);
              }}
              title="编辑这条消息"
              aria-label="编辑这条消息"
            >
              <PencilIcon />
            </button>
          )}
          {!isUser && canRegenerate && onRegenerate && (
            <button
              type="button"
              className="msg-action"
              onClick={onRegenerate}
              title="重新生成这条回复"
              aria-label="重新生成这条回复"
            >
              <RetryIcon />
            </button>
          )}
        </footer>
      )}
    </article>
  );
}

export default memo(Message);
