package com.zhixiaoyuan.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/**
 * 新旧通知差异与变更建议生成。
 *
 * <p>本类是通知差异模块的 Android 实现。页面不得自行复制这套
 * 差异逻辑，只能调用本类。
 *
 * <p>无副作用：只生成结构化结果与建议，不写数据库、不创建或更新任务、不改提醒、
 * 不删除原文件；用户确认后的应用由业务层执行。
 */
public final class NoticeDiff {

    /** 通知的七个标准字段，顺序固定。 */
    public static final List<String> FIELDS = Arrays.asList(
            "title", "audience", "deadline", "location", "materials", "conditions", "submit_method");

    /** 正式差异类型（合同第 149 行）。 */
    public static final String ADDED = "新增";
    public static final String MODIFIED = "修改";
    public static final String REVOKED = "撤销";
    public static final String UNCHANGED = "未变化";
    public static final String CONFLICT = "冲突待确认";

    private NoticeDiff() {
    }

    /**
     * 比较同一事项的新旧通知，生成变更建议。
     *
     * @param oldResult 旧通知的解析结果（含 matter_id、document_id 与七个标准字段）
     * @param newResult 新通知的解析结果；deadline 冲突时带 deadline_conflict 与
     *                  deadline_conflict_evidence
     * @param affectedTaskIdsByField 字段名到受影响任务编号列表的映射，可为 null
     * @throws IllegalArgumentException 两个结果的 matter_id 不同
     */
    public static JSONObject compare(JSONObject oldResult, JSONObject newResult,
                                     JSONObject affectedTaskIdsByField) {
        String oldMatter = oldResult.optString("matter_id", "");
        String newMatter = newResult.optString("matter_id", "");
        if (!oldMatter.equals(newMatter)) {
            throw new IllegalArgumentException("只能比较相同 matter_id 的通知");
        }
        if (affectedTaskIdsByField == null) {
            affectedTaskIdsByField = new JSONObject();
        }

        JSONArray diffs = new JSONArray();
        List<String> evidence = new ArrayList<String>();

        for (String field : FIELDS) {
            Object oldValue = valueOf(oldResult, field);
            Object newValue = valueOf(newResult, field);

            String kind;
            if (sameValue(oldValue, newValue)) {
                kind = UNCHANGED;
            } else if (oldValue == null) {
                kind = ADDED;
            } else if (newValue == null) {
                kind = REVOKED;
            } else {
                kind = MODIFIED;
            }
            boolean needs = !UNCHANGED.equals(kind);
            String reason = null;

            // 新版本正文出现互相冲突的值时，不得自动选择；保留候选证据供用户确认。
            // 生产数据由解析结果给出 deadline_conflict 文本；文本存在即视为冲突，不依赖布尔真值。
            String conflictMessage = newResult.isNull("deadline_conflict")
                    ? null : newResult.optString("deadline_conflict", null);
            if ("deadline".equals(field)
                    && conflictMessage != null && !conflictMessage.isEmpty()) {
                kind = CONFLICT;
                needs = true;
                newValue = null;
                reason = conflictMessage;
            }

            List<String> ids = needs ? stringList(affectedTaskIdsByField.optJSONArray(field))
                    : new ArrayList<String>();

            String oldDocument = stripDocPrefix(oldResult.optString("document_id", ""));
            String newDocument = stripDocPrefix(newResult.optString("document_id", ""));
            String fieldKey = "submit_method".equals(field) ? "submit-method" : field;
            String oldId = "field-" + oldDocument + "-" + fieldKey;
            String newId = "field-" + newDocument + "-" + fieldKey;
            List<String> refs = new ArrayList<String>();
            refs.add(oldId);
            // 冲突项没有"单一的新值"，新版本的依据是解析结果给出的多处候选证据；
            // 只有解析结果没给证据时才退回按字段名构造的编号。
            List<String> conflictCandidates =
                    stringList(newResult.optJSONArray("deadline_conflict_evidence"));
            if (reason != null && !conflictCandidates.isEmpty()) {
                refs.addAll(conflictCandidates);
            } else {
                refs.add(newId);
            }
            evidence.addAll(refs);

            // 差异编号跨版本稳定；新旧来源由 evidence_field_ids 区分。
            String diffDocument = oldDocument.contains("-")
                    ? oldDocument.substring(0, oldDocument.lastIndexOf('-'))
                    : oldDocument;

            JSONObject diff = new JSONObject();
            try {
                diff.put("diff_id", "diff-" + diffDocument + "-" + fieldKey);
                diff.put("field_name", field);
                diff.put("type", kind);
                diff.put("old", oldValue == null ? JSONObject.NULL : oldValue);
                diff.put("new", newValue == null ? JSONObject.NULL : newValue);
                diff.put("needs_confirmation", needs);
                diff.put("reason", reason == null ? JSONObject.NULL : reason);
                diff.put("evidence_field_ids", new JSONArray(refs));
                diff.put("affected_task_ids", new JSONArray(ids));
            } catch (Exception e) {
                throw new IllegalStateException("差异序列化失败", e);
            }
            diffs.put(diff);        }

        // 全字段未变化时保留完整快照，否则只保留有变化的字段。
        List<String> changed = new ArrayList<String>();
        for (int i = 0; i < diffs.length(); i++) {
            JSONObject d = diffs.optJSONObject(i);
            if (d != null && !UNCHANGED.equals(d.optString("type", ""))) {
                changed.add(d.optString("field_name", ""));
            }
        }
        List<String> snapshotFields = changed.isEmpty() ? FIELDS : changed;

        JSONObject oldValueSnapshot = new JSONObject();
        JSONObject suggestedValue = new JSONObject();
        boolean conflict = false;
        Set<String> affected = new LinkedHashSet<String>();
        try {
            for (int i = 0; i < FIELDS.size(); i++) {
                String field = FIELDS.get(i);
                JSONObject d = diffs.getJSONObject(i);
                if (CONFLICT.equals(d.optString("type", ""))) {
                    conflict = true;
                }
                if (!snapshotFields.contains(field)) {
                    continue;
                }
                oldValueSnapshot.put(field,
                        d.isNull("old") ? JSONObject.NULL : d.get("old"));
                if (CONFLICT.equals(d.optString("type", ""))) {
                    suggestedValue.put(field, JSONObject.NULL);
                } else {
                    suggestedValue.put(field, d.isNull("new") ? JSONObject.NULL : d.get("new"));
                }
                JSONArray taskIds = d.optJSONArray("affected_task_ids");
                if (taskIds != null) {
                    for (int t = 0; t < taskIds.length(); t++) {
                        affected.add(taskIds.optString(t, ""));
                    }
                }
            }
        } catch (Exception e) {
            throw new IllegalStateException("建议序列化失败", e);
        }

        String oldDocument = stripDocPrefix(oldResult.optString("document_id", ""));
        String newDocument = stripDocPrefix(newResult.optString("document_id", ""));
        String newVersion = newDocument.contains("-")
                ? newDocument.substring(newDocument.lastIndexOf('-') + 1)
                : newDocument;

        JSONObject proposal = new JSONObject();
        try {
            proposal.put("proposal_id", "proposal-" + oldDocument + "-to-" + newVersion);
            proposal.put("matter_id", oldMatter);
            proposal.put("old_document_id", oldResult.optString("document_id", ""));
            proposal.put("new_document_id", newResult.optString("document_id", ""));
            proposal.put("field_diffs", diffs);
            proposal.put("affected_task_ids", new JSONArray(new ArrayList<String>(affected)));
            proposal.put("old_value", oldValueSnapshot);
            proposal.put("suggested_value", suggestedValue);
            proposal.put("evidence", new JSONArray(evidence));
            proposal.put("confirmation_status", conflict ? "冲突待选择" : "待确认");
            proposal.put("confirmed_at", JSONObject.NULL);
            proposal.put("confirmed_by", JSONObject.NULL);
        } catch (Exception e) {
            throw new IllegalStateException("变更建议序列化失败", e);
        }
        return proposal;
    }

    private static String stripDocPrefix(String documentId) {
        return documentId.startsWith("doc-") ? documentId.substring(4) : documentId;
    }

    private static Object valueOf(JSONObject o, String field) {
        if (!o.has(field) || o.isNull(field)) {
            return null;
        }
        return o.opt(field);
    }

    /**
     * 按规范化后的 JSON 文本比较，兼容字符串、数字、数组与对象。
     * 数组顺序不同即视为不同值，与逐元素比较一致。
     */
    private static boolean sameValue(Object a, Object b) {
        if (a == null || b == null) {
            return a == b;
        }
        String sa = normalize(a);
        String sb = normalize(b);
        return sa.equals(sb);
    }

    private static String normalize(Object v) {
        if (v instanceof JSONArray) {
            return ((JSONArray) v).toString();
        }
        if (v instanceof JSONObject) {
            return ((JSONObject) v).toString();
        }
        if (v instanceof Number) {
            return v.toString();
        }
        return String.valueOf(v);
    }

    private static List<String> stringList(JSONArray array) {
        List<String> out = new ArrayList<String>();
        if (array != null) {
            for (int i = 0; i < array.length(); i++) {
                out.add(array.optString(i, ""));
            }
        }
        return out;
    }
}
