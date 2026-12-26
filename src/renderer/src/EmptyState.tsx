import type { AgentRow } from "./env";
import { ArrowUpRightIcon } from "./Icons";
import { agentNeedsWorkspace } from "../../core/agents";

/**
 * Home hero.
 *
 * PI-Desktop shows one mark, one question, and nothing else competing for
 * attention. The starter prompts are quiet rows rather than bordered cards — a
 * new install should look like a place to type, not a feature menu.
 *
 * The prompts come from each agent's own skills, so the first action is a click
 * instead of a guess about what this particular agent can do.
 */

const EXAMPLES: Record<string, { title: string; description: string; prompts: string[] }> = {
  humanize: {
    title: "把机器味的中文改回人话",
    description: "保留原意与语气，让课程、论文和日常表达自然顺口。",
    prompts: [
      "帮我把这段课程论文摘要去掉 AI 味，意思别改",
      "这段实习总结读起来太像模板，改成我自己的语气",
      "把这份通知改写成给学生看的、不带官腔的版本",
    ],
  },
  figure: {
    title: "从数据到可直接投稿的图",
    description: "根据实验数据和研究内容，制作清晰规范的科研图表。",
    prompts: [
      "用这组实验数据画一张折线图，导出 300dpi 的 png 和 pdf",
      "把这张图的字体改成中文可显示，坐标轴加单位",
      "画一张对比柱状图，配色用 viridis，不要 jet",
    ],
  },
  files: {
    title: "把乱掉的目录整理成能找的状态",
    description: "整理文献、课件和资料目录，提炼重点并保持文件可追溯。",
    prompts: [
      "把这个学期的课件按课程分类，保留原文件名",
      "找出重复的 PDF，列出清单但先别删",
      "把所有文件名统一成 日期_课程_类型 的格式",
    ],
  },
  schedule: {
    title: "把资料变成可追踪的时间线",
    description: "上传通知、课程安排或任务资料，提取节点并逐项跟进。",
    prompts: [
      "整理我上传资料中的全部时间节点",
      "根据资料制定按时间顺序的计划",
      "我已经完成所有节点，开始回顾",
    ],
  },
  inspiration: {
    title: "把一个新想法慢慢想清楚",
    description: "从目标、问题和限制开始，一起发散出不同方向，再找到可以先试的一步。",
    prompts: [
      "我有个还不成熟的想法，想和你慢慢梳理",
      "我想做一件事，但还没想清楚从哪里开始",
      "帮我从不同角度看看这个想法：",
    ],
  },
  companion: {
    title: "先把心里的事说出来",
    description: "你可以从今天发生的一件小事开始；我会先听你说，不急着给建议。",
    prompts: [
      "今天有点累，想找人聊聊",
      "我现在有些烦，不知道怎么说",
      "先听我说说今天发生的事",
    ],
  },
};

/**
 * The product mark, not a decorative illustration.
 *
 * This was a cloud outline with two dots — a generic "AI assistant" glyph that said
 * nothing about this product and did not match the icon on the taskbar. The app's
 * own U mark does, so the screen the user lands on is the same identity as the one
 * they launched.
 *
 * One asset, inverted in the dark theme, rather than a second file that can drift.
 */
function Mark() {
  return (
    <img
      className="empty-mark"
      src="./icon.png"
      alt=""
      aria-hidden="true"
      draggable={false}
    />
  );
}

export default function EmptyState({
  agent,
  workspace,
  onPick,
}: {
  agent: AgentRow | null;
  workspace: string | null;
  onPick: (prompt: string) => void;
}) {
  const example = agent ? EXAMPLES[agent.id] : undefined;
  const workspaceRequired = agent ? agentNeedsWorkspace(agent) : true;

  return (
    <div className="empty view-fade">
      <Mark />

      <h1 className="empty-title">{example?.title ?? "本地 AI 工作台"}</h1>

      <p className="empty-hint">
        {workspace || !workspaceRequired
          ? example?.description ?? "描述你的任务，助手会开始工作"
          : "先在左下角选择工作区目录，然后描述你的任务"}
      </p>

      {example && (
        <div className="empty-starters">
          {example.prompts.map((prompt) => (
            <button key={prompt} className="starter" onClick={() => onPick(prompt)}>
              <span>{prompt}</span>
              <span className="starter-arrow" aria-hidden="true">
                <ArrowUpRightIcon size={12} />
              </span>
            </button>
          ))}
        </div>
      )}

      {agent && agent.tools.length > 0 && (
        <p className="empty-tools">
          可用工具 · {agent.tools.map((tool) => tool === "export_file" ? "导出文件" : tool === "export_presentation" ? "导出演示文稿" : tool).join(" · ")}
        </p>
      )}
    </div>
  );
}
