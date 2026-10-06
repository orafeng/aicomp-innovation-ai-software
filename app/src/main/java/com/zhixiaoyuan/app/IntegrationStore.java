package com.zhixiaoyuan.app;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * 本地集成状态：解析结果落库、变更建议确认门闩、任务与提醒更新、历史保留与删除级联。
 *
 * <p>本类是集成状态在 Android 端的持久化实现。应用可以把 SharedPreferences 替换为数据库或
 * 文件存储，<b>并保持纯业务语义</b>。此处用 SharedPreferences 落盘，语义与业务层
 * 实现逐条对齐：
 *
 * <ul>
 *   <li>解析结果落库不会自动改动任务或提醒；</li>
 *   <li>只有用户确认变更建议时才应用建议值，并保留旧值、确认人和时间；</li>
 *   <li>「冲突待选择」的建议不得直接应用；</li>
 *   <li>删除原文件时删掉解析结果与由它生成的未确认任务，已确认历史保留为审计记录。</li>
 * </ul>
 *
 * <p>页面只负责展示与收集确认，不复制解析或差异规则。
 */
public final class IntegrationStore {

    /** 解析状态沿用 ParseResult v1 的五枚举，顺序固定。 */
    public static final Set<String> PARSE_STATUSES = new LinkedHashSet<String>();

    /** 变更建议的确认状态。 */
    public static final String PENDING = "待确认";
    public static final String CONFLICT_TO_CHOOSE = "冲突待选择";
    public static final String ACCEPTED = "已接受";
    public static final String REJECTED = "已拒绝";

    /**
     * 本地资料归档状态：用户已确认的通知变更。
     *
     * <p>该取值是<b>本地资料归档状态</b>，不属于 ParseResult 的五枚举，因此不改公共合同：
     * 已确认的变更记录不再显示成「待解析」。
     */
    public static final String ARCHIVE_CONFIRMED = "已确认";

    /** 资料尚未进入解析时的本地状态。 */
    public static final String ARCHIVE_STORED = "已保存";

    static {
        PARSE_STATUSES.add("处理中");
        PARSE_STATUSES.add("成功");
        PARSE_STATUSES.add("部分成功");
        PARSE_STATUSES.add("失败");
        PARSE_STATUSES.add("需人工确认");
    }

    private static final String KEY_STATE = "integration_state_v1";

    private final SharedPreferences prefs;

    public IntegrationStore(Context context) {
        prefs = context.getSharedPreferences("integration_state", Context.MODE_PRIVATE);
    }

    // ===== 状态容器 =====

    private JSONObject state() {
        try {
            String raw = prefs.getString(KEY_STATE, null);
            if (raw == null || raw.isEmpty()) {
                return emptyState();
            }
            return new JSONObject(raw);
        } catch (Exception e) {
            return emptyState();
        }
    }

    private static JSONObject emptyState() {
        JSONObject o = new JSONObject();
        try {
            o.put("documents", new JSONObject());
            o.put("parse_results", new JSONObject());
            o.put("proposals", new JSONObject());
            o.put("tasks", new JSONObject());
            o.put("reminders", new JSONObject());
            o.put("history", new JSONArray());
        } catch (Exception ignored) {
            // 空状态构造不会失败
        }
        return o;
    }

    private void persist(JSONObject state) {
        prefs.edit().putString(KEY_STATE, state.toString()).apply();
    }

    private static JSONObject section(JSONObject state, String key) {
        JSONObject o = state.optJSONObject(key);
        if (o == null) {
            o = new JSONObject();
            try {
                state.put(key, o);
            } catch (Exception ignored) {
                // 键合法，不会失败
            }
        }
        return o;
    }

    private static String now() {
        return new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ssXXX", Locale.US).format(new Date());
    }

    // ===== 落库 =====

    /** 保存原文件。必须先有原文件，解析结果才能落库。 */
    public void saveDocument(String documentId, String rawUri, String fileName) {
        JSONObject state = state();
        JSONObject doc = new JSONObject();
        try {
            doc.put("document_id", documentId);
            doc.put("raw_uri", rawUri);
            doc.put("file_name", fileName);
            doc.put("status", ARCHIVE_STORED);
            section(state, "documents").put(documentId, doc);
        } catch (Exception ignored) {
            // 字段均为字符串
        }
        persist(state);
    }

    /**
     * 保存 ParseResult。状态必须是五枚举之一，且原文件已保存。
     *
     * @throws IllegalArgumentException 状态不在五枚举内
     * @throws IllegalStateException    原文件未保存
     */
    public void saveParseResult(JSONObject result) {
        String status = result.optString("status", "");
        if (!PARSE_STATUSES.contains(status)) {
            throw new IllegalArgumentException("不支持的解析状态: " + status);
        }
        String documentId = result.optString("document_id", "");
        JSONObject state = state();
        JSONObject documents = section(state, "documents");
        if (!documents.has(documentId)) {
            throw new IllegalStateException("原文件未保存: " + documentId);
        }
        JSONObject doc = documents.optJSONObject(documentId);
        try {
            section(state, "parse_results").put(documentId, new JSONObject(result.toString()));
            doc.put("parse_status", status);
            doc.put("parse_errors", result.optJSONArray("errors") == null
                    ? new JSONArray() : result.optJSONArray("errors"));
            doc.put("parse_warnings", result.optJSONArray("warnings") == null
                    ? new JSONArray() : result.optJSONArray("warnings"));
        } catch (Exception ignored) {
            // 键合法
        }
        persist(state);
    }

    /** 保存变更建议。确认状态必须是四枚举之一。 */
    public void saveProposal(JSONObject proposal) {
        String status = proposal.optString("confirmation_status", "");
        if (!PENDING.equals(status) && !CONFLICT_TO_CHOOSE.equals(status)
                && !ACCEPTED.equals(status) && !REJECTED.equals(status)) {
            throw new IllegalArgumentException("非法变更确认状态");
        }
        JSONObject state = state();
        try {
            section(state, "proposals").put(proposal.optString("proposal_id", ""),
                    new JSONObject(proposal.toString()));
        } catch (Exception ignored) {
            // 键为字符串
        }
        persist(state);
    }

    // ===== 确认门闩 =====

    /**
     * 用户确认后应用变更建议：更新受影响任务与提醒，保留旧值与确认人、时间。
     *
     * @throws IllegalArgumentException 冲突待选择或非待确认状态
     */
    public JSONObject applyChangeProposal(String proposalId, String confirmer, String confirmedAt) {
        JSONObject state = state();
        JSONObject proposals = section(state, "proposals");
        JSONObject proposal = proposals.optJSONObject(proposalId);
        if (proposal == null) {
            throw new IllegalArgumentException("找不到变更建议: " + proposalId);
        }
        String status = proposal.optString("confirmation_status", "");
        if (CONFLICT_TO_CHOOSE.equals(status)) {
            throw new IllegalArgumentException("冲突待选择的建议不能直接应用");
        }
        if (!PENDING.equals(status)) {
            throw new IllegalArgumentException("变更建议不是待确认状态");
        }

        String stamp = (confirmedAt == null || confirmedAt.isEmpty()) ? now() : confirmedAt;
        JSONObject applied = new JSONObject();
        JSONObject tasks = section(state, "tasks");
        JSONObject reminders = section(state, "reminders");
        JSONArray history = state.optJSONArray("history");
        if (history == null) {
            history = new JSONArray();
            try {
                state.put("history", history);
            } catch (Exception ignored) {
                // 键合法
            }
        }

        try {
            applied = new JSONObject(proposal.toString());
            applied.put("confirmation_status", ACCEPTED);
            applied.put("confirmed_by", confirmer);
            applied.put("confirmed_at", stamp);
            proposals.put(proposalId, applied);

            JSONObject suggested = proposal.optJSONObject("suggested_value");
            JSONArray affected = proposal.optJSONArray("affected_task_ids");
            for (int i = 0; affected != null && i < affected.length(); i++) {
                String taskId = affected.optString(i, "");
                JSONObject oldTask = tasks.optJSONObject(taskId);
                if (oldTask == null) {
                    oldTask = new JSONObject();
                    oldTask.put("task_id", taskId);
                }
                history.put(snapshot("task-before-change", taskId, proposalId, oldTask, stamp));
                JSONObject newTask = new JSONObject(oldTask.toString());
                newTask.put("notice_values", suggested == null ? new JSONObject() : suggested);
                newTask.put("updated_by_proposal", proposalId);
                tasks.put(taskId, newTask);

                JSONObject reminder = reminders.optJSONObject(taskId);
                if (reminder != null) {
                    history.put(snapshot("reminder-before-change", taskId, proposalId, reminder, stamp));
                    reminder.put("source_proposal_id", proposalId);
                    reminder.put("needs_reschedule", true);
                    reminders.put(taskId, reminder);
                }
            }

            JSONObject confirmed = new JSONObject();
            confirmed.put("kind", "proposal-confirmed");
            confirmed.put("proposal_id", proposalId);
            confirmed.put("confirmed_by", confirmer);
            confirmed.put("at", stamp);
            confirmed.put("old_value", proposal.optJSONObject("old_value") == null
                    ? new JSONObject() : proposal.optJSONObject("old_value"));
            confirmed.put("new_value", suggested == null ? new JSONObject() : suggested);
            history.put(confirmed);
        } catch (Exception e) {
            throw new IllegalStateException("应用变更建议失败", e);
        }
        persist(state);
        return applied;
    }

    private static JSONObject snapshot(String kind, String taskId, String proposalId,
                                       JSONObject value, String stamp) throws Exception {
        JSONObject o = new JSONObject();
        o.put("kind", kind);
        o.put("task_id", taskId);
        o.put("proposal_id", proposalId);
        o.put("snapshot", new JSONObject(value.toString()));
        o.put("at", stamp);
        return o;
    }

    /**
     * 删除原文件：连带删除解析结果与由它生成的未确认任务；已确认历史保留为审计记录。
     * 返回被一并删除的任务编号，供页面提示用户。
     */
    public List<String> deleteDocument(String documentId) {
        JSONObject state = state();
        List<String> removedTasks = new ArrayList<String>();
        try {
            section(state, "documents").remove(documentId);
            section(state, "parse_results").remove(documentId);

            JSONObject proposals = section(state, "proposals");
            JSONObject tasks = section(state, "tasks");
            JSONObject reminders = section(state, "reminders");
            List<String> linked = new ArrayList<String>();
            for (java.util.Iterator<String> it = proposals.keys(); it.hasNext(); ) {
                String id = it.next();
                JSONObject p = proposals.optJSONObject(id);
                if (p == null) {
                    continue;
                }
                if (documentId.equals(p.optString("old_document_id", ""))
                        || documentId.equals(p.optString("new_document_id", ""))) {
                    linked.add(id);
                }
            }
            for (String proposalId : linked) {
                JSONObject p = proposals.optJSONObject(proposalId);
                proposals.remove(proposalId);
                if (p != null && !ACCEPTED.equals(p.optString("confirmation_status", ""))) {
                    JSONArray affected = p.optJSONArray("affected_task_ids");
                    for (int i = 0; affected != null && i < affected.length(); i++) {
                        String taskId = affected.optString(i, "");
                        tasks.remove(taskId);
                        reminders.remove(taskId);
                        removedTasks.add(taskId);
                    }
                }
            }
            JSONArray history = state.optJSONArray("history");
            if (history == null) {
                history = new JSONArray();
                state.put("history", history);
            }
            JSONObject record = new JSONObject();
            record.put("kind", "document-deleted");
            record.put("document_id", documentId);
            history.put(record);
        } catch (Exception ignored) {
            // 删除过程中单条损坏不影响其余清理
        }
        persist(state);
        return removedTasks;
    }

    // ===== 读取 =====

    public JSONObject parseResult(String documentId) {
        return section(state(), "parse_results").optJSONObject(documentId);
    }

    public JSONObject proposal(String proposalId) {
        return section(state(), "proposals").optJSONObject(proposalId);
    }

    public JSONObject document(String documentId) {
        return section(state(), "documents").optJSONObject(documentId);
    }

    public JSONArray documents() {
        return section(state(), "documents").names() == null
                ? new JSONArray() : toArray(section(state(), "documents"));
    }

    public JSONArray proposals() {
        return toArray(section(state(), "proposals"));
    }

    public JSONArray history() {
        JSONArray h = state().optJSONArray("history");
        return h == null ? new JSONArray() : h;
    }

    public JSONArray tasks() {
        return toArray(section(state(), "tasks"));
    }

    /** 把以编号为键的对象转成数组，便于页面遍历。 */
    private static JSONArray toArray(JSONObject map) {
        JSONArray out = new JSONArray();
        for (java.util.Iterator<String> it = map.keys(); it.hasNext(); ) {
            JSONObject value = map.optJSONObject(it.next());
            if (value != null) {
                out.put(value);
            }
        }
        return out;
    }

    /** 清空本地集成状态，便于重复验收。 */
    public void reset() {
        prefs.edit().remove(KEY_STATE).apply();
    }
}
