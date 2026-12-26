import { useEffect, useState } from "react";
import { CheckIcon, SpinnerIcon } from "./Icons";

export default function ThinkingBlock({ content, active }: { content: string; active: boolean }) {
  const [elapsed, setElapsed] = useState(0);
  const hasContent = Boolean(content.trim());

  useEffect(() => {
    if (!active) return;
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [active]);

  return (
    <section className="thinking-block" role="status" aria-live="polite" aria-label={hasContent ? "模型推理过程" : "模型处理中"}>
      <div className="thinking-block-head">
        <span className="thinking-block-indicator" aria-hidden="true">
          {active ? <SpinnerIcon size={13} /> : <CheckIcon size={12} />}
        </span>
        <span className="thinking-block-title">{hasContent ? "推理过程" : "模型处理中"}</span>
        <span className="thinking-block-divider" aria-hidden="true" />
        <span className="thinking-block-state">{active ? (hasContent ? "模型正在返回" : "等待响应") : "已完成"}</span>
        {active && <span className="thinking-block-time">{elapsed}s</span>}
      </div>
      <div className="thinking-block-card">
        {content.trim()
          ? <div className="thinking-block-content">{content}</div>
          : <p className="thinking-block-empty">等待模型开始回复</p>}
      </div>
    </section>
  );
}
