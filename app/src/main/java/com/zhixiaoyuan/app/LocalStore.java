package com.zhixiaoyuan.app;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.UUID;

public final class LocalStore {
    private final SharedPreferences prefs;
    public LocalStore(Context c) {
        prefs = c.getSharedPreferences("local_store", Context.MODE_PRIVATE);
        migrateCourses();
    }
    public JSONArray courses() { return readCourses(); }
    public JSONArray assets() { try { return new JSONArray(prefs.getString("assets", "[]")); } catch (Exception e) { return new JSONArray(); } }
    public void addCourse(String title, String teacher, String location, String weekday, String startTime, String endTime, String weeks) {
        JSONArray a = courses(); JSONObject o = new JSONObject();
        try {
            o.put("course_id", newCourseId(a));
            o.put("name", title);
            o.put("title", title); // legacy display alias for older local data
            o.put("teacher", teacher);
            o.put("location", location);
            o.put("weekday", weekday);
            o.put("start_time", startTime);
            o.put("end_time", endTime);
            o.put("teaching_weeks", weeks);
            o.put("weeks", weeks); // legacy display alias
            o.put("needs_schedule_completion", false);
            putEmptyRelations(o);
            a.put(o);
            saveCourses(a);
        } catch (Exception ignored) {}
    }
    public void updateCourse(String courseId, String title, String teacher, String location, String weekday, String startTime, String endTime, String weeks) {
        JSONArray a = courses();
        if (courseId == null || courseId.trim().isEmpty()) return;
        try {
            for (int i = 0; i < a.length(); i++) {
                JSONObject o = a.getJSONObject(i);
                if (!courseId.equals(o.optString("course_id", ""))) continue;
                o.put("name", title);
                o.put("title", title);
                o.put("teacher", teacher);
                o.put("location", location);
                o.put("weekday", weekday);
                o.put("start_time", startTime);
                o.put("end_time", endTime);
                o.put("teaching_weeks", weeks);
                o.put("weeks", weeks);
                o.put("needs_schedule_completion", false);
                saveCourses(a);
                return;
            }
        } catch (Exception ignored) {}
    }
    public void deleteCourse(String courseId) {
        JSONArray a = courses();
        if (courseId == null || courseId.trim().isEmpty()) return;
        JSONArray next = new JSONArray();
        try {
            for (int i = 0; i < a.length(); i++) {
                JSONObject course = a.getJSONObject(i);
                if (courseId.equals(course.optString("course_id", ""))) {
                    recordDeletedRelations(course);
                } else {
                    next.put(course);
                }
            }
        } catch (Exception ignored) {}
        saveCourses(next);
    }
    private void saveCourses(JSONArray courses) { prefs.edit().putString("courses", courses.toString()).apply(); }
    public int selectedWeekday() { return prefs.getInt("selected_weekday", 1); }
    public void setSelectedWeekday(int day) { prefs.edit().putInt("selected_weekday", day).apply(); }
    public String semesterStart() { return prefs.getString("semester_start", ""); }
    public void setSemesterStart(String value) { prefs.edit().putString("semester_start", value).apply(); }
    public int viewWeek() { return prefs.getInt("view_week", 0); }
    public void setViewWeek(int week) { prefs.edit().putInt("view_week", week).apply(); }
    public void addAsset(String name, String kind, String detail) {
        addAssetWithStatus(name, kind, detail, "待解析/本地保留");
    }

    /**
     * 带状态的归档写入。
     *
     * <p>用户确认过的通知变更用「已确认」，不再沿用「待解析」——这样历史状态不会被误读。
     * 修法：归档状态按本地语义取值，不改 ParseResult v1 的五枚举。
     */
    public void addAssetWithStatus(String name, String kind, String detail, String status) {
        JSONArray a = assets(); JSONObject o = new JSONObject();
        try { o.put("name", name); o.put("kind", kind); o.put("detail", detail); o.put("status", status); a.put(o); prefs.edit().putString("assets", a.toString()).apply(); } catch (Exception ignored) {}
    }
    public void addText(String text) { addAsset("粘贴文本", "text", text); }

    private JSONArray readCourses() {
        try { return new JSONArray(prefs.getString("courses", "[]")); }
        catch (Exception e) { return new JSONArray(); }
    }

    /** Migrate stage-six local courses without guessing missing schedule values. */
    private void migrateCourses() {
        JSONArray courses = readCourses();
        boolean changed = false;
        try {
            for (int i = 0; i < courses.length(); i++) {
                JSONObject course = courses.getJSONObject(i);
                if (course.optString("course_id", "").isEmpty()) { course.put("course_id", newCourseId(courses)); changed = true; }
                String name = course.optString("name", "");
                if (name.isEmpty()) { name = course.optString("title", "未命名课程"); course.put("name", name); changed = true; }
                if (!course.has("title")) { course.put("title", name); changed = true; }
                String weeks = course.optString("teaching_weeks", "");
                if (weeks.isEmpty()) { weeks = course.optString("weeks", ""); course.put("teaching_weeks", weeks); changed = true; }
                if (!course.has("weeks")) { course.put("weeks", weeks); changed = true; }
                if (!course.has("weekday")) { course.put("weekday", ""); changed = true; }
                if (!course.has("start_time")) { course.put("start_time", ""); changed = true; }
                if (!course.has("end_time")) { course.put("end_time", ""); changed = true; }
                if (!course.has("needs_schedule_completion")) {
                    course.put("needs_schedule_completion", !hasStructuredSchedule(course)); changed = true;
                }
                if (!course.has("legacy_schedule") && course.has("schedule")) { course.put("legacy_schedule", course.optString("schedule")); changed = true; }
                if (!course.has("document_ids") || !course.has("asset_ids") || !course.has("task_ids")) { putEmptyRelations(course); changed = true; }
            }
        } catch (Exception ignored) {}
        if (changed) saveCourses(courses);
    }

    private boolean hasStructuredSchedule(JSONObject course) {
        String weekday = course.optString("weekday", "");
        String start = course.optString("start_time", "");
        String end = course.optString("end_time", "");
        String weeks = course.optString("teaching_weeks", "");
        return weekday.matches("周[一二三四五六日]")
                && start.matches("(?:[01]\\d|2[0-3]):[0-5]\\d")
                && end.matches("(?:[01]\\d|2[0-3]):[0-5]\\d")
                && !weeks.trim().isEmpty();
    }

    private String newCourseId(JSONArray courses) {
        String id;
        do { id = "course-" + UUID.randomUUID().toString(); }
        while (containsCourseId(courses, id));
        return id;
    }

    private boolean containsCourseId(JSONArray courses, String id) {
        for (int i = 0; i < courses.length(); i++) {
            JSONObject item = courses.optJSONObject(i);
            if (item != null && id.equals(item.optString("course_id", ""))) return true;
        }
        return false;
    }

    private void putEmptyRelations(JSONObject course) throws Exception {
        if (!course.has("document_ids")) course.put("document_ids", new JSONArray());
        if (!course.has("asset_ids")) course.put("asset_ids", new JSONArray());
        if (!course.has("task_ids")) course.put("task_ids", new JSONArray());
    }

    private void recordDeletedRelations(JSONObject course) throws Exception {
        JSONArray history;
        try { history = new JSONArray(prefs.getString("deleted_course_relations", "[]")); }
        catch (Exception e) { history = new JSONArray(); }
        JSONObject record = new JSONObject();
        record.put("course_id", course.optString("course_id", ""));
        record.put("document_ids", course.optJSONArray("document_ids") == null ? new JSONArray() : course.optJSONArray("document_ids"));
        record.put("asset_ids", course.optJSONArray("asset_ids") == null ? new JSONArray() : course.optJSONArray("asset_ids"));
        record.put("task_ids", course.optJSONArray("task_ids") == null ? new JSONArray() : course.optJSONArray("task_ids"));
        record.put("deleted_at", System.currentTimeMillis());
        history.put(record);
        prefs.edit().putString("deleted_course_relations", history.toString()).apply();
    }
}
