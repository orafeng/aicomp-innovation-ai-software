package com.zhixiaoyuan.app;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * 读取随包归档的解析产物（ParseResult / ChangeProposal）。
 *
 * <p>素材放在 `assets/fixtures/`，用于离线演示和回归测试。它们验证的是「识别文本进入
 * ParserAdapter 后字段转换是否正确」，不产生字符准确率、字段准确率或模型准确率。
 * 应用内不得把这些数字显示成准确率。
 */
public final class FixtureAssets {

    private static final String ROOT = "fixtures";
    private static final String GRADE_DIR = ROOT + "/parse-results";
    private static final String PROPOSAL_DIR = ROOT + "/proposals";

    /** 成绩类解析结果（课程考核）。 */
    private static final String[] GRADE_DOCS = {
            "COURSE-001-SIMPLE", "COURSE-002-NESTED", "COURSE-003-INCOMPLETE"};

    /** 通知类解析结果。 */
    private static final String[] NOTICE_DOCS = {
            "NOTICE-002-V1", "NOTICE-002-V2", "NOTICE-003-V1", "NOTICE-003-V2",
            "NOTICE-003-REAL-OCR", "NOTICE-004-V1", "NOTICE-004-V2"};

    private FixtureAssets() {
    }

    public static List<String> gradeFixtures() {
        return Collections.unmodifiableList(java.util.Arrays.asList(GRADE_DOCS));
    }

    public static List<String> noticeFixtures() {
        return Collections.unmodifiableList(java.util.Arrays.asList(NOTICE_DOCS));
    }

    /** 读取一份 ParseResult。 */
    public static JSONObject parseResult(Context context, String sampleId) throws Exception {
        return new JSONObject(read(context, GRADE_DIR + "/" + sampleId + ".parse-result.json"));
    }

    /** 读取一份 ChangeProposal。 */
    public static JSONObject proposal(Context context, String sampleId) throws Exception {
        return new JSONObject(read(context, PROPOSAL_DIR + "/" + sampleId + ".change-proposal.json"));
    }

    /** 读取夹具清单，用于在页面上标明数据来源与口径。 */
    public static JSONObject manifest(Context context) throws Exception {
        return new JSONObject(read(context, ROOT + "/manifest.json"));
    }

    /** 夹具编号对应的中文说明，仅用于页面展示。 */
    public static String describe(String sampleId) {
        if ("COURSE-001-SIMPLE".equals(sampleId)) {
            return "软件工程 · 普通加权（可计算）";
        }
        if ("COURSE-002-NESTED".equals(sampleId)) {
            return "数据库系统 · 一层嵌套加权";
        }
        if ("COURSE-003-INCOMPLETE".equals(sampleId)) {
            return "计算机网络 · 权重不完整（拒绝计算）";
        }
        if (sampleId.startsWith("NOTICE-003")) {
            return "程序设计竞赛 · 截止时间冲突";
        }
        if (sampleId.startsWith("NOTICE-002")) {
            return "实验室安全培训 · 纯文字变化";
        }
        if (sampleId.startsWith("NOTICE-004")) {
            return "软件创新赛 · 截止时间修改（待确认）";
        }
        return sampleId;
    }

    private static String read(Context context, String path) throws Exception {
        try (InputStream in = context.getAssets().open(path)) {
            byte[] buffer = new byte[8192];
            StringBuilder sb = new StringBuilder();
            int count;
            while ((count = in.read(buffer)) != -1) {
                sb.append(new String(buffer, 0, count, StandardCharsets.UTF_8));
            }
            return sb.toString();
        }
    }

    /** 列出 assets 下实际存在的解析结果文件名，用于自检。 */
    public static List<String> listParseResultFiles(Context context) {
        List<String> names = new ArrayList<String>();
        try {
            for (String name : context.getAssets().list(GRADE_DIR)) {
                if (name.endsWith(".parse-result.json")) {
                    names.add(name);
                }
            }
        } catch (Exception ignored) {
            // 目录缺失时返回空列表
        }
        return names;
    }

    /** 把解析结果里的 items 树渲染成带缩进的文本，供页面展示结构与权重。 */
    public static String renderItems(JSONArray items, String indent) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) {
                continue;
            }
            sb.append(indent).append("· ").append(item.optString("name", "未命名"));
            Object weight = item.opt("weight");
            sb.append("  权重 ");
            if (weight == null || weight == JSONObject.NULL) {
                sb.append("未给出");
            } else {
                sb.append(weight);
            }
            sb.append('\n');
            JSONArray children = item.optJSONArray("children");
            if (children != null && children.length() > 0) {
                sb.append(renderItems(children, indent + "  "));
            }
        }
        return sb.toString();
    }
}
