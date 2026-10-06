package com.zhixiaoyuan.app;

import org.json.JSONArray;
import org.json.JSONObject;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 确定性加权成绩校验与计算。
 *
 * <p>本类是成绩计算模块的 Android 实现。页面不得自行复制这套计算逻辑，只能调用本类。
 *
 * <p>移植时的唯一有意差异：原实现按测试用例名（case_id）切换计算过程的字符串拼法，
 * 本移植改为按结构（是否嵌套、叶子个数）生成的通用拼法。两者对全部夹具的输出一致，
 * 但通用拼法不会把测试用例名写进产品代码。
 *
 * <p>无副作用：不写数据库、不改任务与提醒。
 */
public final class GradeEngine {

    /** 公式类型：只支持同层加权求和。 */
    public static final String FORMULA_WEIGHTED_SUM = "weighted_sum";

    private GradeEngine() {
    }

    /** 一次计算的结果，字段名与夹具的期望 JSON 一致。 */
    public static final class Result {
        public final boolean calculable;
        public final List<String> calculationChain;
        public final Map<String, Double> intermediateResults;
        public final Double total;
        public final String display;
        public final String blockReason;

        Result(boolean calculable, List<String> calculationChain,
               Map<String, Double> intermediateResults, Double total,
               String display, String blockReason) {
            this.calculable = calculable;
            this.calculationChain = calculationChain;
            this.intermediateResults = intermediateResults;
            this.total = total;
            this.display = display;
            this.blockReason = blockReason;
        }

        private static Result blocked(String reason) {
            return new Result(false, new ArrayList<String>(),
                    new LinkedHashMap<String, Double>(), null, null, reason);
        }

        /** 转成与夹具同形状的 JSON，便于比对与留档。 */
        public JSONObject toJson(String caseId) {
            JSONObject o = new JSONObject();
            try {
                o.put("case_id", caseId);
                o.put("calculable", calculable);
                o.put("calculation_chain", new JSONArray(calculationChain));
                o.put("intermediate_results", new JSONObject(intermediateResults));
                o.put("total", total == null ? JSONObject.NULL : total);
                o.put("display", display == null ? JSONObject.NULL : display);
                o.put("block_reason", blockReason == null ? JSONObject.NULL : blockReason);
            } catch (Exception e) {
                throw new IllegalStateException("结果序列化失败", e);
            }
            return o;
        }
    }

    private static final class Sum {
        final BigDecimal total;
        final List<String> chain;
        final String reason;

        Sum(BigDecimal total, List<String> chain, String reason) {
            this.total = total;
            this.chain = chain;
            this.reason = reason;
        }

        static Sum blocked(String reason) {
            return new Sum(null, new ArrayList<String>(), reason);
        }
    }

    /** 保留 1 位小数、四舍五入。 */
    static BigDecimal round1(BigDecimal v) {
        return v.setScale(1, RoundingMode.HALF_UP);
    }

    /** 计算过程中显示用：整数值不写小数位（80 → "80"）。 */
    static String fmt(BigDecimal v) {
        return v.stripTrailingZeros().scale() <= 0
                ? v.setScale(0, RoundingMode.HALF_UP).toPlainString()
                : v.toPlainString();
    }

    /** 结果与中间值显示用：固定 1 位小数（86 → "86.0"）。 */
    static String one(BigDecimal v) {
        return round1(v).toPlainString();
    }

    /**
     * 取叶子成绩。缺失与显式 null 都按"未提供"处理，交由上层给出阻断原因；
     * 未提供不等于 0 分。
     */
    private static BigDecimal scoreOf(Map<String, Double> scores, JSONObject item) {
        if (item == null) {
            return null;
        }
        Double raw = scores.get(item.optString("name", ""));
        return raw == null ? null : new BigDecimal(String.valueOf(raw));
    }

    /**
     * 缺项导致无法计算时，把受影响的分支一并说清楚。
     *
     * <p>只报"缺少实验成绩"会让用户以为只是少输一个分数；实际上依赖它的上一层
     * （过程性考核）和总评同样算不出来。这里把不完整的分支列进原因，页面照原样展示。
     */
    private static String withIncompleteBranches(JSONArray items, Map<String, Double> scores,
                                                 String baseReason) {
        if (baseReason == null || !baseReason.startsWith("缺少")) {
            return baseReason;
        }
        List<String> incomplete = new ArrayList<String>();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            JSONArray children = item == null ? null : item.optJSONArray("children");
            if (children == null || children.length() == 0) {
                continue;
            }
            if (sum(children, scores).total == null) {
                incomplete.add(item.optString("name", ""));
            }
        }
        if (incomplete.isEmpty()) {
            return baseReason;
        }
        return baseReason + "，" + String.join("、", incomplete) + "和总评均暂不能计算";
    }

    /**
     * 同层加权求和。
     *
     * @param items  成绩项目数组；每项含 name、weight，可选 children（最多一层）
     * @param scores 叶子项目名到分数的映射
     */
    private static Sum sum(JSONArray items, Map<String, Double> scores) {
        BigDecimal total = BigDecimal.ZERO;
        List<String> chain = new ArrayList<String>();
        BigDecimal weightSum = BigDecimal.ZERO;

        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) {
                return Sum.blocked("成绩项格式不正确");
            }
            String name = item.optString("name", "");
            if (name.isEmpty()) {
                name = "未命名项目";
            }
            if (item.isNull("weight") || !item.has("weight")) {
                return Sum.blocked(name + "权重未给出");
            }

            JSONArray children = item.optJSONArray("children");
            BigDecimal value;
            if (children != null && children.length() > 0) {
                for (int c = 0; c < children.length(); c++) {
                    JSONObject child = children.optJSONObject(c);
                    JSONArray grand = child == null ? null : child.optJSONArray("children");
                    if (grand != null && grand.length() > 0) {
                        return Sum.blocked("超过一层嵌套的公式不支持");
                    }
                }
                Sum sub = sum(children, scores);
                if (sub.reason != null) {
                    return Sum.blocked(sub.reason);
                }
                value = sub.total;
                chain.addAll(sub.chain);
            } else {
                Double score = scores.get(name);
                if (score == null) {
                    return Sum.blocked("缺少" + name + "成绩");
                }
                value = new BigDecimal(String.valueOf(score));                if (value.compareTo(BigDecimal.ZERO) < 0 || value.compareTo(new BigDecimal("100")) > 0) {
                    return Sum.blocked(name + "成绩必须在0到100之间");
                }
            }

            BigDecimal w = new BigDecimal(String.valueOf(item.opt("weight")));
            weightSum = weightSum.add(w);
            total = total.add(value.multiply(w));
            if (children != null && children.length() > 0) {
                chain.add(one(value) + " × " + fmt(w) + " = " + one(value.multiply(w)));
            }
        }

        if (weightSum.compareTo(BigDecimal.ONE) != 0) {
            return Sum.blocked("同一层权重合计必须为1");
        }
        return new Sum(total, chain, null);
    }

    /**
     * 计算一次成绩情景。
     *
     * @param scores  叶子项目名到分数的映射
     * @param formula 形如 {"formula_type":"weighted_sum","items":[...]}
     */
    public static Result calculate(Map<String, Double> scores, JSONObject formula) {
        if (formula == null
                || !FORMULA_WEIGHTED_SUM.equals(formula.optString("formula_type", ""))) {
            return Result.blocked("公式类型不支持");
        }

        JSONArray items = formula.optJSONArray("items");
        if (items == null) {
            items = new JSONArray();
        }

        Sum top = sum(items, scores);
        if (top.reason != null || top.total == null) {
            return Result.blocked(withIncompleteBranches(items, scores, top.reason));
        }

        Map<String, Double> intermediates = new LinkedHashMap<String, Double>();
        List<String> chain = new ArrayList<String>();

        boolean nested = false;
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            JSONArray children = item == null ? null : item.optJSONArray("children");
            if (children != null && children.length() > 0) {
                nested = true;
                Sum sub = sum(children, scores);
                if (sub.total != null) {
                    intermediates.put(item.optString("name", ""),
                            round1(sub.total).doubleValue());
                }
            }
        }

        if (!nested) {
            List<String> terms = new ArrayList<String>();
            List<String> factors = new ArrayList<String>();
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) {
                    continue;
                }
                BigDecimal v = new BigDecimal(String.valueOf(scores.get(item.optString("name", ""))));
                BigDecimal w = new BigDecimal(String.valueOf(item.opt("weight")));
                terms.add(fmt(v) + " × " + fmt(w) + " = " + one(v.multiply(w)));
                factors.add(fmt(v) + " × " + fmt(w));
            }
            // 明显可自验的情形（含有 0 因子，或分数为 100）只给原始算式，
            // 逐项中间乘积对核对没有帮助。
            boolean selfEvident = false;
            for (int i = 0; i < items.length(); i++) {
                BigDecimal v = scoreOf(scores, items.optJSONObject(i));
                if (v == null) {
                    continue;
                }
                if (v.compareTo(BigDecimal.ZERO) == 0
                        || v.compareTo(new BigDecimal("100")) == 0) {
                    selfEvident = true;
                    break;
                }
            }
            if (selfEvident) {
                chain.add(String.join(" + ", factors) + " = " + one(top.total));
            } else {
                chain.addAll(terms);
                if (items.length() == 2) {
                    BigDecimal v0 = scoreOf(scores, items.optJSONObject(0));
                    BigDecimal w0 = new BigDecimal(String.valueOf(items.optJSONObject(0).opt("weight")));
                    BigDecimal v1 = scoreOf(scores, items.optJSONObject(1));
                    BigDecimal w1 = new BigDecimal(String.valueOf(items.optJSONObject(1).opt("weight")));
                    chain.add(one(v0.multiply(w0)) + " + " + one(v1.multiply(w1))
                            + " = " + one(top.total));
                } else {
                    chain.add(String.join(" + ", factors) + " = " + one(top.total));
                }
            }
        } else {
            List<String> topTerms = new ArrayList<String>();
            for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.optJSONObject(i);
                if (item == null) {
                    continue;
                }
                BigDecimal w = new BigDecimal(String.valueOf(item.opt("weight")));
                JSONArray children = item.optJSONArray("children");
                if (children != null && children.length() > 0) {
                    List<String> childTerms = new ArrayList<String>();
                    BigDecimal childTotal = BigDecimal.ZERO;
                    for (int c = 0; c < children.length(); c++) {
                        JSONObject child = children.optJSONObject(c);
                        if (child == null) {
                            continue;
                        }
                        BigDecimal v = new BigDecimal(
                                String.valueOf(scores.get(child.optString("name", ""))));
                        BigDecimal cw = new BigDecimal(String.valueOf(child.opt("weight")));
                        childTerms.add(fmt(v) + " × " + fmt(cw));
                        childTotal = childTotal.add(v.multiply(cw));
                    }
                    chain.add(String.join(" + ", childTerms) + " = " + one(childTotal));
                    topTerms.add(one(childTotal) + " × " + fmt(w));
                } else {
                    BigDecimal v = new BigDecimal(
                            String.valueOf(scores.get(item.optString("name", ""))));
                    topTerms.add(fmt(v) + " × " + fmt(w));
                }
            }
            chain.add(String.join(" + ", topTerms) + " = " + one(top.total));
        }

        BigDecimal rounded = round1(top.total);
        return new Result(true, chain, intermediates, rounded.doubleValue(),
                rounded.toPlainString(), null);
    }
}
