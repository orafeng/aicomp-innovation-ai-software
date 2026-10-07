package com.zhixiaoyuan.app;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.provider.MediaStore;
import android.view.View;
import android.view.LayoutInflater;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.FrameLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Spinner;
import android.widget.ArrayAdapter;
import android.widget.DatePicker;
import android.app.DatePickerDialog;

import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Calendar;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;

public class MainActivity extends Activity {
    private static final int REQUEST_FILE = 20;
    private static final int REQUEST_JSON = 21;
    private static final int REQUEST_CAMERA = 30;
    private LocalStore store;
    private IntegrationStore integration;
    private LinearLayout list;
    private FrameLayout contentContainer;
    private int currentPage = 0;
    private File cameraFile;
    private AlertDialog weekDialog;

    private int dp(float value) { return (int) (value * getResources().getDisplayMetrics().density + .5f); }

    private TextView label(String text) {
        TextView view = new TextView(this);
        view.setText(text);
        view.setTextAppearance(this, R.style.AppTextAppearance_Body);
        int padding = getResources().getDimensionPixelSize(R.dimen.space_8);
        view.setPadding(padding, padding, padding, padding);
        return view;
    }

    /** Keep the app content clear of system bars and display cutouts on Android 15+. */
    private void applySystemBarInsets() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        View root = findViewById(R.id.activity_root);
        int left = root.getPaddingLeft();
        int top = root.getPaddingTop();
        int right = root.getPaddingRight();
        int bottom = root.getPaddingBottom();
        ViewCompat.setOnApplyWindowInsetsListener(root, (view, windowInsets) -> {
            Insets safeInsets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            view.setPadding(left + safeInsets.left, top + safeInsets.top,
                    right + safeInsets.right, bottom + safeInsets.bottom);
            return windowInsets;
        });
        ViewCompat.requestApplyInsets(root);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        store = new LocalStore(this);
        integration = new IntegrationStore(this);
        loadUpstreamParseResults();
        render();
    }

    /** 把随包归档的解析结果落进本地集成状态。 */
    private void loadUpstreamParseResults() {
        for (String sampleId : FixtureAssets.gradeFixtures()) {
            ingestOne(sampleId);
        }
        for (String sampleId : FixtureAssets.noticeFixtures()) {
            ingestOne(sampleId);
        }
    }

    private void ingestOne(String sampleId) {
        try {
            org.json.JSONObject result = FixtureAssets.parseResult(this, sampleId);
            String documentId = result.optString("document_id", "");
            if (documentId.isEmpty()) {
                return;
            }
            if (integration.document(documentId) == null) {
                integration.saveDocument(documentId, "assets/fixtures/" + sampleId,
                        sampleId + ".parse-result.json");
            }
            integration.saveParseResult(result);
        } catch (Exception error) {
            // 单份素材异常不影响其余素材；详情见「集成状态」页
        }
    }

    private void render() {
        if (contentContainer == null) {
            setContentView(R.layout.activity_main);
            applySystemBarInsets();
            contentContainer = findViewById(R.id.content_container);
            findViewById(R.id.action_semester).setOnClickListener(view -> chooseSemesterStart());
            findViewById(R.id.nav_home).setOnClickListener(view -> showPage(0));
            findViewById(R.id.nav_schedule).setOnClickListener(view -> showPage(1));
            findViewById(R.id.nav_materials).setOnClickListener(view -> showPage(2));
            findViewById(R.id.nav_pending).setOnClickListener(view -> showPage(3));
        }
        showPage(currentPage);
    }

    private View inflatePage(int layoutId) {
        return LayoutInflater.from(this).inflate(layoutId, contentContainer, false);
    }

    private void showPage(int page) {
        currentPage = page;
        View view;
        if (page == 0) view = buildHomePage();
        else if (page == 1) view = buildSchedulePage();
        else if (page == 2) view = buildMaterialsPage();
        else view = buildPendingPage();
        contentContainer.removeAllViews();
        contentContainer.addView(view);
        Button[] nav = {findViewById(R.id.nav_home), findViewById(R.id.nav_schedule), findViewById(R.id.nav_materials), findViewById(R.id.nav_pending)};
        for (int i = 0; i < nav.length; i++) {
            nav[i].setSelected(i == page);
            nav[i].setTextColor(i == page ? getColor(R.color.primary) : getColor(R.color.onSurfaceVariant));
        }
    }

    private View buildHomePage() {
        View view = inflatePage(R.layout.view_home);
        view.findViewById(R.id.action_camera).setOnClickListener(v -> takePhoto());
        view.findViewById(R.id.action_file).setOnClickListener(v -> pickFiles(REQUEST_FILE, new String[]{"application/pdf", "image/jpeg", "image/png"}));
        view.findViewById(R.id.action_text).setOnClickListener(v -> pasteText());
        view.findViewById(R.id.action_open_schedule).setOnClickListener(v -> showPage(1));
        view.findViewById(R.id.action_open_pending).setOnClickListener(v -> showPage(3));
        view.findViewById(R.id.action_open_materials).setOnClickListener(v -> showPage(2));
        TextView schedule = view.findViewById(R.id.home_schedule_body);
        schedule.setText(homeCourseSummary());
        TextView materials = view.findViewById(R.id.home_materials_body);
        materials.setText(homeMaterialsSummary());
        TextView pending = view.findViewById(R.id.home_pending_body);
        pending.setText("通知建议 " + integration.proposals().length() + " 条 · 解析资料 " + integration.documents().length() + " 份");
        return view;
    }

    private View buildSchedulePage() {
        View view = inflatePage(R.layout.view_schedule);
        view.findViewById(R.id.action_week_view).setOnClickListener(v -> showWeekView());
        view.findViewById(R.id.action_add_course).setOnClickListener(v -> addCourse(-1));
        view.findViewById(R.id.action_schedule_semester).setOnClickListener(v -> chooseSemesterStart());
        ((TextView) view.findViewById(R.id.schedule_summary_body)).setText(homeCourseSummary());
        return view;
    }

    private View buildMaterialsPage() {
        View view = inflatePage(R.layout.view_materials);
        view.findViewById(R.id.action_material_file).setOnClickListener(v -> pickFiles(REQUEST_FILE, new String[]{"application/pdf", "image/jpeg", "image/png"}));
        view.findViewById(R.id.action_material_photo).setOnClickListener(v -> takePhoto());
        view.findViewById(R.id.action_material_text).setOnClickListener(v -> pasteText());
        view.findViewById(R.id.action_material_json).setOnClickListener(v -> pickFiles(REQUEST_JSON, new String[]{"application/json", "text/*"}));
        view.findViewById(R.id.action_archive).setOnClickListener(v -> showArchive());
        view.findViewById(R.id.action_delete_document).setOnClickListener(v -> showDeleteDocument());
        ((TextView) view.findViewById(R.id.materials_summary)).setText(homeMaterialsSummary());
        return view;
    }

    private View buildPendingPage() {
        View view = inflatePage(R.layout.view_pending);
        view.findViewById(R.id.action_notice_review).setOnClickListener(v -> showNoticeReview());
        view.findViewById(R.id.action_grade_review).setOnClickListener(v -> showGradeReview());
        view.findViewById(R.id.action_integration).setOnClickListener(v -> showIntegration());
        ((TextView) view.findViewById(R.id.pending_summary)).setText("通知变更审核、成绩测算和集成状态均沿用本地确认门闩。\n待确认建议：" + integration.proposals().length());
        return view;
    }

    private String homeCourseSummary() {
        ArrayList<JSONObject> courses = new ArrayList<>();
        int week = store.viewWeek() <= 0 ? currentWeek() : store.viewWeek();
        JSONArray all = store.courses();
        for (int i = 0; i < all.length(); i++) {
            JSONObject c = all.optJSONObject(i);
            if (c != null && !courseNeedsScheduleCompletion(c) && inWeek(courseWeeks(c), week)) courses.add(c);
        }
        Collections.sort(courses, (left, right) -> compareCourseTime(left, right));
        if (courses.isEmpty()) {
            int pending = 0;
            for (int i = 0; i < all.length(); i++) {
                JSONObject c = all.optJSONObject(i);
                if (c != null && courseNeedsScheduleCompletion(c)) pending++;
            }
            return pending == 0 ? "暂无课程\n请先在课表中添加课程。"
                    : "有 " + pending + " 门旧课程待补充周视图字段\n请打开课表编辑后再安排周次。";
        }
        JSONObject c = courses.get(0);
        return courseName(c) + "\n" + c.optString("weekday") + " " + c.optString("start_time") + "-" + c.optString("end_time") + "\n" + c.optString("teacher") + " · " + c.optString("location");
    }

    private String homeMaterialsSummary() {
        JSONArray assets = store.assets();
        if (assets.length() == 0) return "暂无资料\n从快速记录开始添加。";
        JSONObject latest = assets.optJSONObject(assets.length() - 1);
        return latest == null ? "已有资料" : latest.optString("name") + "\n" + archiveStatus(latest);
    }

    private void addCourse(int editIndex) {
        LinearLayout form = new LinearLayout(this); form.setOrientation(LinearLayout.VERTICAL);
        String[] names = {"课程名称*", "教师", "地点", "开始时间（HH:mm）", "结束时间（HH:mm）", "上课周次（如 1-16）"}; EditText[] fields = new EditText[6];
        JSONObject existing = null; try { if (editIndex >= 0) existing = store.courses().getJSONObject(editIndex); } catch (Exception ignored) {}
        for (int i = 0; i < fields.length; i++) { fields[i] = new EditText(this); fields[i].setHint(names[i]); form.addView(fields[i]); }
        Spinner weekday = new Spinner(this); String[] days = {"周一","周二","周三","周四","周五","周六","周日"}; weekday.setAdapter(new ArrayAdapter<String>(this, android.R.layout.simple_spinner_dropdown_item, days)); form.addView(weekday);
        if (existing != null) { fields[0].setText(courseName(existing)); fields[1].setText(existing.optString("teacher")); fields[2].setText(existing.optString("location")); fields[3].setText(existing.optString("start_time")); fields[4].setText(existing.optString("end_time")); fields[5].setText(courseWeeks(existing)); weekday.setSelection(Math.max(0, dayIndex(existing.optString("weekday")))); }
        final JSONObject current = existing;
        new AlertDialog.Builder(this).setTitle(editIndex < 0 ? "添加课程" : "修改课程").setView(form).setPositiveButton("保存", (dialog, which) -> {
            if (fields[0].getText().toString().trim().isEmpty()) { showText("保存失败", "课程名称不能为空。"); return; }
            String[] v = new String[6]; for (int i = 0; i < fields.length; i++) v[i] = fields[i].getText().toString().trim();
            int startMinutes = parseTimeMinutes(v[3]); int endMinutes = parseTimeMinutes(v[4]);
            if (startMinutes < 0 || endMinutes < 0) { showText("保存失败", "开始时间和结束时间必须使用 HH:mm 格式（小时 00-23，分钟 00-59）。"); return; }
            if (v[5].isEmpty()) { showText("保存失败", "上课周次不能为空，例如 1-16。"); return; }
            if (endMinutes <= startMinutes) { showText("保存失败", "结束时间必须晚于开始时间。"); return; }
            if (editIndex < 0) {
                store.addCourse(v[0], v[1], v[2], days[weekday.getSelectedItemPosition()], v[3], v[4], v[5]);
            } else if (current != null) {
                store.updateCourse(current.optString("course_id", ""), v[0], v[1], v[2], days[weekday.getSelectedItemPosition()], v[3], v[4], v[5]);
            }
            render();
        }).setNegativeButton("取消", null).show();
    }

    private int dayIndex(String day) { for (int i = 0; i < 7; i++) if (("周" + "一二三四五六日".charAt(i)).equals(day)) return i; return 0; }
    private void chooseSemesterStart() { Calendar now = Calendar.getInstance(); new DatePickerDialog(this, (view, year, month, day) -> { store.setSemesterStart(String.format(Locale.US, "%04d-%02d-%02d", year, month + 1, day)); store.setViewWeek(0); showWeekView(); }, now.get(Calendar.YEAR), now.get(Calendar.MONTH), now.get(Calendar.DAY_OF_MONTH)).show(); }
    private void showCourseDetail(int index) {
        try {
            JSONObject c = store.courses().getJSONObject(index);
            String body = "课程名称：" + courseName(c) + "\n教师：" + c.optString("teacher")
                    + "\n地点：" + c.optString("location") + "\n星期：" + c.optString("weekday")
                    + "\n开始时间：" + c.optString("start_time") + "\n结束时间：" + c.optString("end_time")
                    + "\n上课周次：" + courseWeeks(c);
            if (courseNeedsScheduleCompletion(c)) {
                body += "\n\n该课程来自旧版本，周视图字段尚未补齐，请点击“修改”完善星期、时间和上课周次。";
            }
            String courseId = c.optString("course_id", "");
            new AlertDialog.Builder(this)
                    .setTitle("课程详情")
                    .setMessage(body)
                    .setPositiveButton("修改", (d, w) -> addCourse(index))
                    .setNeutralButton("删除", (d, w) -> confirmDeleteCourse(courseId, courseName(c)))
                    .setNegativeButton("关闭", null)
                    .show();
        } catch (Exception ignored) {
        }
    }

    private void confirmDeleteCourse(final String courseId, String title) {
        new AlertDialog.Builder(this)
                .setTitle("确认删除课程")
                .setMessage("将删除课程「" + title + "」，并从对应周视图移除。")
                .setPositiveButton("删除", (dialog, which) -> {
                    store.deleteCourse(courseId);
                    render();
                })
                .setNegativeButton("取消", null)
                .show();
    }
    private void showWeekView() {
        if (weekDialog != null && weekDialog.isShowing()) {
            weekDialog.dismiss();
        }

        int day = store.selectedWeekday();
        int nowWeek = currentWeek();
        int savedWeek = store.viewWeek();
        int week = savedWeek <= 0 ? nowWeek : Math.max(1, savedWeek);
        store.setViewWeek(week);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.addView(label("学期起始日：" + (store.semesterStart().isEmpty() ? "未设置" : store.semesterStart())
                + "\n当前周：第" + nowWeek + "周 · 查看第" + week + "周"));

        LinearLayout weekNav = new LinearLayout(this);
        Button prev = new Button(this);
        prev.setText("上一周");
        prev.setOnClickListener(v -> {
            store.setViewWeek(Math.max(1, week - 1));
            showWeekView();
        });
        Button next = new Button(this);
        next.setText("下一周");
        next.setOnClickListener(v -> {
            store.setViewWeek(week + 1);
            showWeekView();
        });
        weekNav.addView(prev, new LinearLayout.LayoutParams(0, dp(52), 1));
        weekNav.addView(next, new LinearLayout.LayoutParams(0, dp(52), 1));
        box.addView(weekNav);

        HorizontalScrollView dayScroll = new HorizontalScrollView(this);
        dayScroll.setHorizontalScrollBarEnabled(false);
        dayScroll.setFillViewport(true);
        LinearLayout days = new LinearLayout(this);
        days.setOrientation(LinearLayout.HORIZONTAL);
        String[] names = {"周一", "周二", "周三", "周四", "周五", "周六", "周日"};
        for (int i = 0; i < 7; i++) {
            Button b = new Button(this);
            final int d = i + 1;
            b.setText(names[i]);
            b.setTextSize(14);
            b.setSingleLine(true);
            b.setMaxLines(1);
            b.setMinWidth(0);
            b.setMinHeight(0);
            b.setPadding(dp(1), 0, dp(1), 0);
            b.setOnClickListener(v -> {
                store.setSelectedWeekday(d);
                showWeekView();
            });
            LinearLayout.LayoutParams dayParams = new LinearLayout.LayoutParams(dp(48), dp(52));
            dayParams.setMargins(dp(1), 0, dp(1), 0);
            days.addView(b, dayParams);
        }
        dayScroll.addView(days);
        box.addView(dayScroll);

        JSONArray a = store.courses();
        ArrayList<JSONObject> allWeek = new ArrayList<>();
        ArrayList<JSONObject> selectedDay = new ArrayList<>();
        ArrayList<JSONObject> pendingSchedule = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) {
            try {
                JSONObject c = a.getJSONObject(i);
                if (inWeek(courseWeeks(c), week)) {
                    if (courseNeedsScheduleCompletion(c)) {
                        pendingSchedule.add(c);
                    } else {
                        allWeek.add(c);
                        if (dayName(day).equals(c.optString("weekday"))) {
                            selectedDay.add(c);
                        }
                    }
                }
            } catch (Exception ignored) {
            }
        }
        Collections.sort(allWeek, (x, y) -> compareCourseTime(x, y));
        Collections.sort(selectedDay, (x, y) -> compareCourseTime(x, y));
        box.addView(label("本周最早课程：" + (allWeek.isEmpty() ? "暂无"
                : courseName(allWeek.get(0)) + " · "
                + allWeek.get(0).optString("weekday") + " "
                + allWeek.get(0).optString("start_time"))));
        if (selectedDay.isEmpty()) {
            box.addView(label("所选星期暂无课程。"));
        }
        for (JSONObject c : selectedDay) {
            Button item = new Button(this);
            item.setText(c.optString("start_time") + "-" + c.optString("end_time")
                    + "  " + courseName(c) + "\n"
                    + c.optString("teacher") + " · " + c.optString("location")
                    + " · 第" + courseWeeks(c) + "周");
            item.setTextSize(14);
            item.setMinHeight(dp(52));
            item.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
            item.setOnClickListener(v -> {
                int courseIndex = courseStoreIndex(c);
                closeWeekDialog();
                if (courseIndex >= 0) showCourseDetail(courseIndex);
            });
            box.addView(item);
        }

        if (!pendingSchedule.isEmpty()) {
            box.addView(label("待补充课程（旧版本数据）"));
            for (JSONObject c : pendingSchedule) {
                Button item = new Button(this);
                String legacy = c.optString("legacy_schedule", "未记录原课程安排");
                item.setText(courseName(c) + "\n原安排：" + legacy + "\n请编辑补齐周视图字段");
                item.setTextSize(14);
                item.setMinHeight(getResources().getDimensionPixelSize(R.dimen.touch_target));
                item.setGravity(android.view.Gravity.START | android.view.Gravity.CENTER_VERTICAL);
                item.setOnClickListener(v -> {
                    int courseIndex = courseStoreIndex(c);
                    closeWeekDialog();
                    if (courseIndex >= 0) showCourseDetail(courseIndex);
                });
                box.addView(item);
            }
        }

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.addView(box);
        weekDialog = new AlertDialog.Builder(this)
                .setTitle("周视图")
                .setView(scroll)
                .setPositiveButton("关闭", null)
                .create();
        weekDialog.setOnDismissListener(dialog -> {
            if (weekDialog == dialog) {
                weekDialog = null;
            }
        });
        weekDialog.show();
    }

    private int courseStoreIndex(JSONObject target) {
        JSONArray courses = store.courses();
        String id = target == null ? "" : target.optString("course_id", "");
        for (int i = 0; i < courses.length(); i++) {
            JSONObject candidate = courses.optJSONObject(i);
            if (candidate == target || (!id.isEmpty() && id.equals(candidate.optString("course_id", "")))) {
                return i;
            }
        }
        return -1;
    }

    private void closeWeekDialog() {
        if (weekDialog != null && weekDialog.isShowing()) weekDialog.dismiss();
        weekDialog = null;
    }

    @Override
    public void onBackPressed() {
        if (weekDialog != null && weekDialog.isShowing()) {
            closeWeekDialog();
            return;
        }
        if (currentPage != 0) {
            showPage(0);
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (weekDialog != null && weekDialog.isShowing()) {
            weekDialog.dismiss();
        }
        weekDialog = null;
        super.onDestroy();
    }
    private String courseName(JSONObject course) {
        String value = course == null ? "" : course.optString("name", "");
        return value.isEmpty() ? (course == null ? "" : course.optString("title", "未命名课程")) : value;
    }
    private String courseWeeks(JSONObject course) {
        String value = course == null ? "" : course.optString("teaching_weeks", "");
        return value.isEmpty() ? (course == null ? "" : course.optString("weeks", "")) : value;
    }
    private boolean courseNeedsScheduleCompletion(JSONObject course) {
        if (course == null) return true;
        if (course.optBoolean("needs_schedule_completion", false)) return true;
        return !course.optString("weekday", "").matches("周[一二三四五六日]")
                || parseTimeMinutes(course.optString("start_time", "")) < 0
                || parseTimeMinutes(course.optString("end_time", "")) < 0
                || courseWeeks(course).trim().isEmpty();
    }
    private int parseTimeMinutes(String value) { if (value == null || !value.matches("(?:[01]\\d|2[0-3]):[0-5]\\d")) return -1; return Integer.parseInt(value.substring(0, 2)) * 60 + Integer.parseInt(value.substring(3, 5)); }
    private int weekdayIndex(String value) { for (int i = 0; i < 7; i++) if (dayName(i + 1).equals(value)) return i; return 7; }
    private int compareCourseTime(JSONObject left, JSONObject right) { int dayCompare = Integer.compare(weekdayIndex(left.optString("weekday")), weekdayIndex(right.optString("weekday"))); if (dayCompare != 0) return dayCompare; int leftTime = parseTimeMinutes(left.optString("start_time")); int rightTime = parseTimeMinutes(right.optString("start_time")); if (leftTime < 0) leftTime = Integer.MAX_VALUE; if (rightTime < 0) rightTime = Integer.MAX_VALUE; return Integer.compare(leftTime, rightTime); }
    private String dayName(int d){return "周"+"一二三四五六日".charAt(Math.max(0,Math.min(6,d-1)));}
    private int currentWeek(){if(store.semesterStart().isEmpty())return 1;try{String[] p=store.semesterStart().split("-");Calendar s=Calendar.getInstance();s.set(Integer.parseInt(p[0]),Integer.parseInt(p[1])-1,Integer.parseInt(p[2]),0,0,0);long diff=Calendar.getInstance().getTimeInMillis()-s.getTimeInMillis();return Math.max(1,(int)(diff/(7L*24*3600*1000))+1);}catch(Exception e){return 1;}}
    private boolean inWeek(String value,int week){if(value==null||value.isEmpty())return true;try{if(value.contains("-")){String[]p=value.split("-");return week>=Integer.parseInt(p[0].trim())&&week<=Integer.parseInt(p[1].trim());}for(String v:value.split(","))if(Integer.parseInt(v.trim())==week)return true;}catch(Exception ignored){}return false;}

    private void pasteText() {
        EditText input = new EditText(this); input.setHint("粘贴通知或课程文本"); input.setMinLines(6);
        new AlertDialog.Builder(this).setTitle("粘贴文本").setView(input).setPositiveButton("保存", (dialog, which) -> {
            if (input.getText().length() > 0) { store.addText(input.getText().toString()); render(); }
        }).setNegativeButton("取消", null).show();
    }

    private void pickFiles(int requestCode, String[] mimeTypes) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT); intent.setType("*/*");
        intent.putExtra(Intent.EXTRA_MIME_TYPES, mimeTypes); intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, false);
        intent.addCategory(Intent.CATEGORY_OPENABLE); startActivityForResult(intent, requestCode);
    }

    private void takePhoto() {
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { requestPermissions(new String[]{Manifest.permission.CAMERA}, REQUEST_CAMERA); return; }
        try {
            File dir = new File(getFilesDir(), "camera"); if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("无法创建相机目录");
            String stamp = new SimpleDateFormat("yyyyMMdd_HHmmss", Locale.US).format(new Date()); cameraFile = new File(dir, "IMG_" + stamp + ".jpg");
            Uri output = FileProvider.getUriForFile(this, getPackageName() + ".fileprovider", cameraFile);
            Intent intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE); intent.putExtra(MediaStore.EXTRA_OUTPUT, output);
            intent.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION); startActivityForResult(intent, REQUEST_CAMERA);
        } catch (Exception error) { store.addAsset("相机入口", "camera", "无法创建照片文件：" + error.getMessage()); render(); }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode != REQUEST_CAMERA) return;
        // 拒绝授权也要给出可理解的提示与补救路径，不能静默退回主页。
        if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            takePhoto();
        } else {
            new AlertDialog.Builder(this).setTitle("无法拍照")
                    .setMessage("没有相机权限，拍照入口用不了。可以再次授权，或先去系统设置里打开本应用的相机权限。")
                    .setPositiveButton("再次授权", (dialog, which) -> requestPermissions(new String[]{Manifest.permission.CAMERA}, REQUEST_CAMERA))
                    .setNegativeButton("知道了", null)
                    .show();
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data); if (resultCode != RESULT_OK) return;
        if (requestCode == REQUEST_FILE || requestCode == REQUEST_JSON) {
            if (data == null || data.getData() == null) return; Uri source = data.getData(); String localPath = copyToPrivateStorage(source);
            if (localPath != null) store.addAsset(displayName(source), requestCode == REQUEST_JSON ? "json" : "file", localPath); render();
        } else if (requestCode == REQUEST_CAMERA && cameraFile != null && cameraFile.exists()) { store.addAsset(cameraFile.getName(), "camera", cameraFile.getAbsolutePath()); render(); }
    }

    private String copyToPrivateStorage(Uri source) {
        File dir = new File(getFilesDir(), "imports"); if (!dir.exists() && !dir.mkdirs()) return null;
        File target = new File(dir, System.currentTimeMillis() + "_" + displayName(source).replaceAll("[^A-Za-z0-9._-]", "_"));
        try (InputStream input = getContentResolver().openInputStream(source); FileOutputStream output = new FileOutputStream(target)) {
            if (input == null) return null; byte[] buffer = new byte[8192]; int count;
            while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count); return target.getAbsolutePath();
        } catch (Exception error) { return null; }
    }

    private String displayName(Uri uri) { String name = uri.getLastPathSegment(); return name == null || name.trim().isEmpty() ? "导入资料" : name; }

    // 数据源为 assets/fixtures 中的解析结果夹具，不在页面内硬编码样例。
    // 夹具用于回归测试，不代表 OCR 准确率测量结果。

    /** 无参展示 COURSE-001 的演示分数；有参时按用户输入计算。 */
    private void showGradeReview() {
        showGradeDetail("COURSE-001-SIMPLE", demoScore(), "演示输入：平时成绩 80、期末考试成绩 70");
    }

    private Map<String, Double> demoScore() {
        Map<String, Double> scores = new LinkedHashMap<String, Double>();
        scores.put("平时成绩", 80.0);
        scores.put("期末考试成绩", 70.0);
        scores.put("作业", 80.0);
        scores.put("实验", 90.0);
        scores.put("期末考试成绩", 70.0);
        scores.put("过程性考核", 86.0);
        scores.put("平时表现", 80.0);
        scores.put("期末考试", 70.0);
        return scores;
    }

    private void showGradeDetail(String sampleId, Map<String, Double> overrides, String inputNote) {
        try {
            JSONObject result = FixtureAssets.parseResult(this, sampleId);
            JSONObject assessment = result.optJSONObject("course_assessment");
            String documentId = result.optString("document_id", "");
            JSONObject document = integration.document(documentId);
            String parseStatus = document == null
                    ? result.optString("status", "") : document.optString("parse_status", "");

            StringBuilder sb = new StringBuilder();
            sb.append("解析结果：").append(sampleId).append('\n');
            sb.append("说明：").append(FixtureAssets.describe(sampleId)).append('\n');
            sb.append("解析状态：").append(parseStatus).append('\n');
            if (!result.optString("parse_result_id", "").isEmpty()) {
                sb.append("解析编号：").append(result.optString("parse_result_id")).append('\n');
            }
            sb.append('\n');

            if (assessment == null) {
                sb.append("该资料没有课程考核结构。\n");
                showText("成绩测算", sb.toString());
                return;
            }

            sb.append("成绩结构：\n");
            sb.append(FixtureAssets.renderItems(assessment.optJSONArray("items"), "  "));
            sb.append('\n');

            Map<String, Double> scores = new LinkedHashMap<String, Double>(overrides);
            GradeEngine.Result calculated = GradeEngine.calculate(scores, assessment);

            if (calculated.calculable) {
                sb.append(inputNote).append('\n');
                sb.append("公式校验：可计算\n");
                sb.append("计算过程：\n");
                for (String step : calculated.calculationChain) {
                    sb.append("  ").append(step).append('\n');
                }
                sb.append("\n当前总评：").append(calculated.display).append('\n');
                sb.append("\n以上为确定性计算结果，不含模型推断。\n");
            } else {
                sb.append("公式校验：暂不能计算\n");
                sb.append("原因：").append(calculated.blockReason).append('\n');
                sb.append("\n页面不输出总评数字——不完整公式不猜结果。\n");
            }
            sb.append("\n每个项目的权重与原文位置保存在解析结果的字段证据里。");
            showText("成绩测算", sb.toString());
        } catch (Exception error) {
            showText("成绩测算失败", String.valueOf(error));
        }
    }

    private static final String[][] NOTICE_PAIRS = {
            {"NOTICE-002", "V1", "V2", "实验室安全培训 · 纯文字变化"},
            {"NOTICE-003", "V1", "V2", "程序设计竞赛 · 截止时间冲突"},
            {"NOTICE-004", "V1", "V2", "软件创新赛 · 截止时间修改（待确认）"},
    };

    private void showNoticeReview() {
        try {
            StringBuilder sb = new StringBuilder();
            sb.append("同一事项的新旧通知对照\n\n");
            for (int i = 0; i < NOTICE_PAIRS.length; i++) {
                String[] pair = NOTICE_PAIRS[i];
                JSONObject proposal = FixtureAssets.proposal(this, pair[0]);
                sb.append("【").append(pair[0]).append("】").append(pair[3]).append('\n');
                JSONArray diffs = proposal.optJSONArray("field_diffs");
                int changed = 0;
                for (int d = 0; diffs != null && d < diffs.length(); d++) {
                    JSONObject item = diffs.optJSONObject(d);
                    String type = item.optString("type", "");
                    if (NoticeDiff.UNCHANGED.equals(type)) {
                        continue;
                    }
                    changed++;
                    sb.append("  · ").append(item.optString("field_name"))
                            .append("：").append(type).append('\n');
                    sb.append("      旧值：").append(text(item.opt("old"))).append('\n');
                    sb.append("      新值：").append(text(item.opt("new"))).append('\n');
                    if (!item.isNull("reason")) {
                        sb.append("      说明：").append(item.optString("reason")).append('\n');
                    }
                }
                if (changed == 0) {
                    sb.append("  · 七个标准字段全部未变化\n");
                }
                sb.append("  确认状态：").append(proposal.optString("confirmation_status")).append('\n');
                JSONArray affected = proposal.optJSONArray("affected_task_ids");
                sb.append("  受影响任务：").append(affected == null ? 0 : affected.length()).append(" 条\n\n");
            }
            sb.append("未确认前不改动任务与提醒；上面的值都还只是建议。");

            final String[] reviewIds = {"NOTICE-002", "NOTICE-003", "NOTICE-004"};
            final String[] reviewLabels = {
                    "审核 NOTICE-002 · 纯文字变化",
                    "审核 NOTICE-003 · 截止时间冲突",
                    "审核 NOTICE-004 · 截止时间修改（待确认）"};
            new AlertDialog.Builder(this)
                    .setTitle("通知变更审核")
                    .setMessage(sb.toString())
                    .setItems(reviewLabels, (dialog, which) -> confirmNotice(reviewIds[which]))
                    .setNegativeButton("关闭", null)
                    .show();
        } catch (Exception error) {
            showText("通知变更审核失败", String.valueOf(error));
        }
    }

    /** 逐条确认一份变更建议；冲突项不会被应用。 */
    private void confirmNotice(String sampleId) {
        try {
            final JSONObject proposal = FixtureAssets.proposal(this, sampleId);
            final String proposalId = proposal.optString("proposal_id", "");
            final String status = proposal.optString("confirmation_status", "");

            StringBuilder sb = new StringBuilder();
            sb.append("变更建议：").append(proposalId).append('\n');
            sb.append("确认状态：").append(status).append("\n\n");
            JSONArray diffs = proposal.optJSONArray("field_diffs");
            for (int i = 0; diffs != null && i < diffs.length(); i++) {
                JSONObject item = diffs.optJSONObject(i);
                if (NoticeDiff.UNCHANGED.equals(item.optString("type", ""))) {
                    continue;
                }
                sb.append("· ").append(item.optString("field_name"))
                        .append("：").append(item.optString("type")).append('\n');
                sb.append("    ").append(text(item.opt("old")))
                        .append(" → ").append(text(item.opt("new"))).append('\n');
            }
            sb.append("\n受影响任务：");
            JSONArray affected = proposal.optJSONArray("affected_task_ids");
            for (int i = 0; affected != null && i < affected.length(); i++) {
                sb.append(affected.optString(i)).append(' ');
            }
            if (IntegrationStore.CONFLICT_TO_CHOOSE.equals(status)) {
                sb.append("\n\n⚠ 该事项存在冲突，系统不替用户选择。");
                sb.append("按合同第 155 行与集成层语义，");
                sb.append("「冲突待选择」的建议暂不能整体应用——请先处理冲突字段。");
            }

            new AlertDialog.Builder(this)
                    .setTitle("确认变更建议")
                    .setMessage(sb.toString())
                    .setPositiveButton("确认更新", (dialog, which) -> {
                        // 已接受过的建议不再重复保存夹具状态，否则会把「已接受」覆盖回
                        // 「待确认」，导致同意图可以反复应用并产生重复历史。
                        JSONObject existing = integration.proposal(proposalId);
                        if (existing == null
                                || IntegrationStore.PENDING.equals(
                                        existing.optString("confirmation_status", ""))) {
                            integration.saveProposal(proposal);
                        }
                        applyProposal(proposalId);
                    })
                    .setNegativeButton("暂不确认", null)
                    .show();
        } catch (Exception error) {
            showText("确认失败", String.valueOf(error));
        }
    }

    /** 应用已确认的建议：落库任务与提醒，归档状态用「已确认」（修复 F-04）。 */
    private void applyProposal(String proposalId) {
        try {
            // 重复确认的防护：同一变更建议只能应用一次，避免重复写历史与重复改任务。
            JSONObject current = integration.proposal(proposalId);
            if (current != null
                    && IntegrationStore.ACCEPTED.equals(
                            current.optString("confirmation_status", ""))) {
                showText("无需重复确认",
                        "这条变更建议已经确认过了。\n\n"
                                + "确认人：" + current.optString("confirmed_by") + "\n"
                                + "确认时间：" + current.optString("confirmed_at") + "\n\n"
                                + "同一建议重复应用会产生重复的任务更新与历史记录，"
                                + "因此本次未再次执行。");
                return;
            }

            JSONObject applied = integration.applyChangeProposal(proposalId, "本机用户", null);
            JSONObject suggested = applied.optJSONObject("suggested_value");

            StringBuilder changed = new StringBuilder();
            if (suggested != null) {
                for (java.util.Iterator<String> it = suggested.keys(); it.hasNext(); ) {
                    String field = it.next();
                    Object value = suggested.opt(field);
                    if (value == null || value == JSONObject.NULL) {
                        continue; // 冲突项保持为空，不自动选择
                    }
                    changed.append(field).append(" → ").append(text(value)).append("；");
                }
            }

            store.addAssetWithStatus("通知变更（已确认）", "notice-change",
                    "事项 " + applied.optString("matter_id") + " 已确认：" + changed,
                    IntegrationStore.ARCHIVE_CONFIRMED);

            showText("已确认更新",
                    "已按确认结果更新任务与提醒。\n\n" + changed
                            + "\n确认人：" + applied.optString("confirmed_by")
                            + "\n确认时间：" + applied.optString("confirmed_at")
                            + "\n\n旧值与确认记录已存入历史，归档状态为「已确认」。");
            render();
        } catch (Exception error) {
            showText("应用变更失败", String.valueOf(error));
        }
    }

    /** 集成状态：上游解析结果、变更建议、任务、提醒与历史。 */
    private void showIntegration() {
        try {
            JSONObject manifest = FixtureAssets.manifest(this);
            StringBuilder sb = new StringBuilder();
            sb.append("上游素材：离线解析演示夹具\n");
            sb.append("ParseResult：").append(manifest.optJSONArray("parse_result_samples") == null
                    ? 0 : manifest.optJSONArray("parse_result_samples").length()).append(" 份\n");
            sb.append("ChangeProposal：").append(manifest.optJSONArray("change_proposal_samples") == null
                    ? 0 : manifest.optJSONArray("change_proposal_samples").length()).append(" 份\n");
            sb.append("夹具是否等于准确率测量：")
                    .append(manifest.optBoolean("fixture_ocr_is_accuracy_measurement", false) ? "是" : "否")
                    .append("\n\n");

            JSONArray documents = integration.documents();
            sb.append("已落库资料（").append(documents.length()).append("）：\n");
            for (int i = 0; i < documents.length(); i++) {
                JSONObject doc = documents.optJSONObject(i);
                sb.append("  · ").append(doc.optString("file_name"))
                        .append("  解析状态：").append(doc.optString("parse_status")).append('\n');
            }

            JSONArray proposals = integration.proposals();
            sb.append("\n变更建议（").append(proposals.length()).append("）：\n");
            for (int i = 0; i < proposals.length(); i++) {
                JSONObject p = proposals.optJSONObject(i);
                sb.append("  · ").append(p.optString("proposal_id"))
                        .append("  ").append(p.optString("confirmation_status")).append('\n');
            }

            JSONArray tasks = integration.tasks();
            sb.append("\n任务（").append(tasks.length()).append("）：\n");
            for (int i = 0; i < tasks.length(); i++) {
                JSONObject t = tasks.optJSONObject(i);
                sb.append("  · ").append(t.optString("task_id"))
                        .append("  来源建议：").append(t.optString("updated_by_proposal")).append('\n');
            }

            JSONArray history = integration.history();
            sb.append("\n历史记录（").append(history.length()).append("）：\n");
            int show = Math.min(history.length(), 8);
            for (int i = history.length() - show; i < history.length(); i++) {
                JSONObject h = history.optJSONObject(i);
                sb.append("  · ").append(h.optString("kind"));
                if (!h.optString("task_id", "").isEmpty()) {
                    sb.append("  ").append(h.optString("task_id"));
                }
                if (!h.optString("at", "").isEmpty()) {
                    sb.append("  ").append(h.optString("at"));
                }
                sb.append('\n');
            }

            sb.append("\n说明：以上为本地集成状态，解析状态沿用 ParseResult v1 五枚举；");
            sb.append("已确认的变更使用本地归档状态「已确认」，不改公共合同。");
            showText("集成状态", sb.toString());
        } catch (Exception error) {
            showText("集成状态读取失败", String.valueOf(error));
        }
    }

    /**
     * 删除原文件：连带删除解析结果与由它生成的未确认任务，已确认历史保留为审计记录。
     * 这是集成层的删除级联语义，页面只负责触发并显示结果。
     */
    private void showDeleteDocument() {
        try {
            JSONArray documents = integration.documents();
            if (documents.length() == 0) {
                showText("删除原文件", "当前没有已落库的资料。");
                return;
            }
            final String[] ids = new String[documents.length()];
            final String[] labels = new String[documents.length()];
            for (int i = 0; i < documents.length(); i++) {
                JSONObject doc = documents.optJSONObject(i);
                ids[i] = doc.optString("document_id", "");
                labels[i] = doc.optString("file_name", ids[i])
                        + "（" + doc.optString("parse_status", "") + "）";
            }
            new AlertDialog.Builder(this)
                    .setTitle("删除原文件")
                    .setItems(labels, (dialog, which) -> confirmDelete(ids[which], labels[which]))
                    .setNegativeButton("取消", null)
                    .show();
        } catch (Exception error) {
            showText("删除失败", String.valueOf(error));
        }
    }

    private void confirmDelete(final String documentId, String label) {
        new AlertDialog.Builder(this)
                .setTitle("确认删除")
                .setMessage("将删除：" + label
                        + "\n\n同时删除它的解析结果，以及由它生成的尚未确认的任务与提醒。"
                        + "\n已确认的变更历史会保留。")
                .setPositiveButton("删除", (dialog, which) -> {
                    java.util.List<String> removed = integration.deleteDocument(documentId);
                    String note = removed.isEmpty()
                            ? "\n没有未确认任务被连带删除。"
                            : "\n连带删除未确认任务：" + removed;
                    showText("已删除", "已删除 " + label + note
                            + "\n\n已确认历史记录保留在「集成状态」页。");
                    render();
                })
                .setNegativeButton("取消", null)
                .show();
    }

    private void showArchive() {
        JSONArray assets = store.assets();
        StringBuilder sb = new StringBuilder();
        sb.append("资料归档（").append(assets.length()).append(" 条）\n\n");
        if (assets.length() == 0) {
            sb.append("暂无资料。\n");
        }
        for (int i = 0; i < assets.length(); i++) {
            try {
                JSONObject o = assets.getJSONObject(i);
                sb.append(i + 1).append(". ").append(o.optString("name"))
                        .append("  [").append(o.optString("kind")).append("]\n");
                sb.append("    状态：").append(archiveStatus(o)).append('\n');
                String detail = o.optString("detail", "");
                if (detail.length() > 80) {
                    detail = detail.substring(0, 80) + "…";
                }
                sb.append("    位置/内容：").append(detail).append('\n');
            } catch (Exception ignored) {
                // 单条损坏不影响其余条目展示
            }
        }
        sb.append("\n说明：应用内不做 OCR 识别，解析结果来自随包提供的演示夹具；");
        sb.append("用户确认过的通知变更归档状态为「已确认」，与待解析资料区分显示。");
        showText("资料归档", sb.toString());
    }

    private String text(Object value) {
        if (value == null || value == JSONObject.NULL) {
            return "（空）";
        }
        if (value instanceof JSONArray) {
            JSONArray array = (JSONArray) value;
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < array.length(); i++) {
                if (i > 0) {
                    sb.append("、");
                }
                sb.append(array.optString(i, ""));
            }
            return sb.toString();
        }
        return String.valueOf(value);
    }

    private void showText(String title, String body) {
        TextView view = new TextView(this);
        view.setText(body);
        view.setTextAppearance(this, R.style.AppTextAppearance_Body);
        int horizontal = getResources().getDimensionPixelSize(R.dimen.space_20);
        int vertical = getResources().getDimensionPixelSize(R.dimen.space_12);
        view.setPadding(horizontal, vertical, horizontal, vertical);
        ScrollView scroll = new ScrollView(this);
        scroll.addView(view);
        new AlertDialog.Builder(this).setTitle(title).setView(scroll)
                .setPositiveButton("关闭", null).show();
    }

    /**
     * 归档条目的显示状态。
     *
     * <p>通知变更记录本身就是"用户已确认"的产物，因此一律显示为「已确认」。这条规则按
     * 记录类型判断，而不是只依赖写入时的状态字符串——否则升级前写入的旧记录会一直显示
     * 成「待解析/本地保留」，把已经处理完的东西说成没处理完。
     */
    private String archiveStatus(JSONObject asset) {
        if ("notice-change".equals(asset.optString("kind", ""))) {
            return IntegrationStore.ARCHIVE_CONFIRMED;
        }
        return asset.optString("status", "");
    }
}
