package com.zhixiaoyuan.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 夹具回归：用成绩与通知夹具驱动本地确定性模块，逐字段比对期望输出。
 *
 * <p>本类同时被两处使用：命令行回归工具（Android 之外运行，用于在设备测试前先证明移植
 * 结果与夹具一致）和 App 内的自检按钮。它不读文件——夹具文本由调用方传入，避免依赖
 * 文件系统或 Context。
 */
public final class FixtureRunner {

    private FixtureRunner() {
    }

    /** 一条回归结果。 */
    public static final class Check {
        public final String label;
        public final boolean passed;
        public final String detail;

        Check(String label, boolean passed, String detail) {
            this.label = label;
            this.passed = passed;
            this.detail = detail;
        }
    }

    /** 成绩夹具的公式定义。 */
    private static JSONObject gradeFormula(String label) {
        try {
            if ("G-02".equals(label) || "G-02-MISSING-SCORE".equals(label)) {
                JSONObject process = new JSONObject();
                process.put("name", "过程性考核");
                process.put("weight", 0.5);
                JSONArray children = new JSONArray();
                children.put(item("作业", 0.4));
                children.put(item("实验", 0.6));
                process.put("children", children);

                JSONObject finals = item("期末考试成绩", 0.5);
                JSONObject formula = new JSONObject();
                formula.put("formula_type", GradeEngine.FORMULA_WEIGHTED_SUM);
                formula.put("items", new JSONArray().put(process).put(finals));
                return formula;
            }
            if ("G-03".equals(label)) {
                JSONObject missing = new JSONObject();
                missing.put("name", "期末考试");
                missing.put("weight", JSONObject.NULL);
                missing.put("children", new JSONArray());

                JSONObject formula = new JSONObject();
                formula.put("formula_type", GradeEngine.FORMULA_WEIGHTED_SUM);
                formula.put("items", new JSONArray()
                        .put(item("平时表现", 0.3))
                        .put(item("实验", 0.3))
                        .put(missing));
                return formula;
            }
            // G-01 / G-04-ZERO / G-05-HUNDRED
            JSONObject formula = new JSONObject();
            formula.put("formula_type", GradeEngine.FORMULA_WEIGHTED_SUM);
            formula.put("items", new JSONArray()
                    .put(item("平时成绩", 0.4))
                    .put(item("期末考试成绩", 0.6)));
            return formula;
        } catch (Exception e) {
            throw new IllegalStateException("公式构造失败: " + label, e);
        }
    }

    private static JSONObject item(String name, double weight) throws Exception {
        JSONObject o = new JSONObject();
        o.put("name", name);
        o.put("weight", weight);
        o.put("children", new JSONArray());
        return o;
    }

    private static final String[] GRADE_LABELS = {
            "G-01", "G-02", "G-02-MISSING-SCORE", "G-03", "G-04-ZERO", "G-05-HUNDRED"};

    /**
     * 跑全部成绩夹具。
     *
     * @param inputs 标签 → 输入 JSON 文本（含 scores）
     * @param expects 标签 → 期望 JSON 文本
     */
    public static List<Check> runGrades(Map<String, String> inputs, Map<String, String> expects) {
        List<Check> checks = new ArrayList<Check>();
        for (String label : GRADE_LABELS) {
            String inputText = inputs.get(label);
            String expectText = expects.get(label);
            if (inputText == null || expectText == null) {
                checks.add(new Check(label, false, "缺少夹具文本"));
                continue;
            }
            try {
                JSONObject input = new JSONObject(inputText);
                JSONObject scoresJson = input.getJSONObject("scores");
                Map<String, Double> scores = new LinkedHashMap<String, Double>();
                for (java.util.Iterator<String> it = scoresJson.keys(); it.hasNext(); ) {
                    String k = it.next();
                    if (scoresJson.isNull(k)) {
                        continue; // 未提供不等于 0 分
                    }
                    scores.put(k, scoresJson.getDouble(k));
                }
                GradeEngine.Result actual = GradeEngine.calculate(scores, gradeFormula(label));
                JSONObject expected = new JSONObject(expectText);
                checks.add(diff(label, actual.toJson(label), expected,
                        new String[]{"calculable", "calculation_chain", "intermediate_results",
                                "total", "display", "block_reason"}));
            } catch (Exception e) {
                checks.add(new Check(label, false, "异常: " + e));
            }
        }
        return checks;
    }

    /**
     * 跑一条通知差异夹具。
     *
     * @param expectedDiff 期望的 DIFF JSON 文本（同时用于反推新旧通知输入）
     * @param withConflict 是否注入 deadline 冲突（NOTICE-003 为 true）
     */
    public static Check runNotice(String label, String expectedDiff, boolean withConflict) {
        try {
            JSONObject expected = new JSONObject(expectedDiff);
            JSONObject oldRaw = new JSONObject();
            JSONObject newRaw = new JSONObject();
            oldRaw.put("matter_id", expected.getString("matter_id"));
            oldRaw.put("document_id", expected.getString("old_document_id"));
            newRaw.put("matter_id", expected.getString("matter_id"));
            newRaw.put("document_id", expected.getString("new_document_id"));

            JSONArray diffs = expected.getJSONArray("field_diffs");
            JSONObject taskMap = new JSONObject();
            JSONObject deadlineDiff = null;
            for (int i = 0; i < diffs.length(); i++) {
                JSONObject d = diffs.getJSONObject(i);
                String field = d.getString("field_name");
                oldRaw.put(field, d.isNull("old") ? JSONObject.NULL : d.get("old"));
                // 冲突项的 new 为 null；此处按夹具原样保留，由下面的冲突字段另行注入候选证据。
                newRaw.put(field, d.isNull("new") ? JSONObject.NULL : d.get("new"));
                if ("deadline".equals(field)) {
                    deadlineDiff = d;
                }
                JSONArray affected = d.getJSONArray("affected_task_ids");
                if (affected.length() > 0) {
                    taskMap.put(field, affected);
                }
            }
            if (withConflict && deadlineDiff != null) {
                // 夹具的冲突场景：候选证据是正文与附件两处，差异项的 new/deadline 保持为空。
                newRaw.put("deadline", JSONObject.NULL);
                newRaw.put("deadline_conflict", deadlineDiff.optString("reason", ""));
                JSONArray conflictRefs = new JSONArray();
                conflictRefs.put(expected.getString("new_document_id")
                        .replace("doc-", "field-") + "-deadline-body");
                conflictRefs.put(expected.getString("new_document_id")
                        .replace("doc-", "field-") + "-deadline-attachment");
                newRaw.put("deadline_conflict_evidence", conflictRefs);
            }

            JSONObject actual = NoticeDiff.compare(oldRaw, newRaw, taskMap);

            List<String> problems = new ArrayList<String>();
            compareField(problems, "proposal_id", actual.optString("proposal_id"),
                    expected.optString("proposal_id"));
            compareField(problems, "affected_task_ids", actual.optJSONArray("affected_task_ids"),
                    expected.optJSONArray("affected_task_ids"));
            compareField(problems, "suggested_value", actual.optJSONObject("suggested_value"),
                    expected.optJSONObject("suggested_value"));
            compareField(problems, "confirmation_status", actual.optString("confirmation_status"),
                    expected.optString("confirmation_status"));
            compareField(problems, "old_value", actual.optJSONObject("old_value"),
                    expected.optJSONObject("old_value"));
            compareField(problems, "evidence", actual.optJSONArray("evidence"),
                    expected.optJSONArray("evidence"));

            JSONArray actualDiffs = actual.optJSONArray("field_diffs");
            for (int i = 0; i < diffs.length(); i++) {
                JSONObject want = diffs.getJSONObject(i);
                JSONObject got = actualDiffs == null ? null : actualDiffs.optJSONObject(i);
                if (got == null) {
                    problems.add(want.optString("field_name") + ": 缺少差异项");
                    continue;
                }
                String field = want.optString("field_name");
                for (String key : new String[]{"diff_id", "field_name", "type",
                        "needs_confirmation", "affected_task_ids"}) {
                    compareField(problems, field + "." + key, got.opt(key), want.opt(key));
                }
                compareJsonish(problems, field + ".old", got.opt("old"), want.opt("old"));
                compareJsonish(problems, field + ".new", got.opt("new"), want.opt("new"));
            }

            return new Check(label, problems.isEmpty(),
                    problems.isEmpty() ? "与期望一致" : join(problems));
        } catch (Exception e) {
            return new Check(label, false, "异常: " + e);
        }
    }

    private static Check diff(String label, JSONObject actual, JSONObject expected, String[] keys) {
        List<String> problems = new ArrayList<String>();
        for (String key : keys) {
            Object a = actual.opt(key);
            Object b = expected.opt(key);
            if (!jsonEquals(a, b)) {
                problems.add(key + ": 实际=" + jsonText(a) + " 期望=" + jsonText(b));
            }
        }
        return new Check(label, problems.isEmpty(),
                problems.isEmpty() ? "与期望一致" : join(problems));
    }

    private static void compareField(List<String> problems, String name, Object actual, Object expected) {
        if (!jsonEquals(actual, expected)) {
            problems.add(name + ": 实际=" + jsonText(actual) + " 期望=" + jsonText(expected));
        }
    }

    /** JSONArray/JSONObject 用文本比较；null 与 JSONObject.NULL 视为相等。 */
    private static void compareJsonish(List<String> problems, String name, Object a, Object b) {
        compareField(problems, name, a, b);
    }

    private static boolean jsonEquals(Object a, Object b) {
        boolean aNull = a == null || a == JSONObject.NULL;
        boolean bNull = b == null || b == JSONObject.NULL;
        if (aNull || bNull) {
            return aNull && bNull;
        }
        if (a instanceof Number && b instanceof Number) {
            return ((Number) a).doubleValue() == ((Number) b).doubleValue();
        }
        return jsonText(a).equals(jsonText(b));
    }

    private static String jsonText(Object v) {
        if (v == null || v == JSONObject.NULL) {
            return "null";
        }
        if (v instanceof JSONArray || v instanceof JSONObject) {
            return v.toString();
        }
        return String.valueOf(v);
    }

    private static String join(List<String> items) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < items.size(); i++) {
            if (i > 0) {
                sb.append("; ");
            }
            sb.append(items.get(i));
        }
        return sb.toString();
    }
}
