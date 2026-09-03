package com.celldiary.full;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.text.InputType;
import android.text.TextUtils;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final String PREFS = "cell_diary_full_v2";
    private static final String K_CELLS = "cells";
    private static final String K_RECORDS = "records";
    private static final String K_HELP = "help_cases";
    private static final String K_LABS = "labs";
    private static final String K_PROTOCOLS = "protocols";
    private static final String K_TEMPLATES = "templates";
    private static final int REQ_CAMERA = 4101;
    private static final int REQ_GALLERY = 4102;
    private static final int REQ_CAMERA_PERMISSION = 4103;

    private SharedPreferences prefs;
    private LinearLayout page;
    private Spinner moduleSpinner;
    private String pendingRecordId;
    private Uri pendingCameraUri;
    private String aiRecordId;
    private final ExecutorService aiExecutor = Executors.newSingleThreadExecutor();
    private final SimpleDateFormat displayDate = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.CHINA);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        buildShell();
        if (!prefs.getBoolean("privacyAccepted", false)) showPrivacyConsent();
    }

    @Override
    protected void onDestroy() {
        aiExecutor.shutdownNow();
        super.onDestroy();
    }

    private void buildShell() {
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.rgb(247, 250, 248));

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.VERTICAL);
        header.setPadding(dp(18), dp(16), dp(18), dp(12));
        TextView title = text("显微日记", 26, true);
        TextView sub = text("Android 完整版 · 实验现场 / 离线 / AI", 13, false);
        sub.setTextColor(Color.rgb(80, 104, 93));
        header.addView(title);
        header.addView(sub);
        root.addView(header);

        moduleSpinner = new Spinner(this);
        String[] modules = {"首页", "Cell", "帮我看看", "课题组", "Protocol", "AI 助手", "工具", "设置"};
        ArrayAdapter<String> adapter = new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, modules);
        moduleSpinner.setAdapter(adapter);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        sp.setMargins(dp(14), 0, dp(14), dp(8));
        root.addView(moduleSpinner, sp);

        ScrollView scroll = new ScrollView(this);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(14), dp(4), dp(14), dp(36));
        scroll.addView(page);
        root.addView(scroll, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);

        moduleSpinner.setOnItemSelectedListener(new android.widget.AdapterView.OnItemSelectedListener() {
            @Override public void onItemSelected(android.widget.AdapterView<?> parent, View view, int position, long id) {
                switch (position) {
                    case 0: showDashboard(); break;
                    case 1: showCells(); break;
                    case 2: showHelp(); break;
                    case 3: showLabs(); break;
                    case 4: showProtocols(); break;
                    case 5: showAi(); break;
                    case 6: showTools(); break;
                    case 7: showSettings(); break;
                }
            }
            @Override public void onNothingSelected(android.widget.AdapterView<?> parent) {}
        });
    }

    private void clearPage() { page.removeAllViews(); }

    private void showDashboard() {
        clearPage();
        JSONArray cells = load(K_CELLS), records = load(K_RECORDS), helps = load(K_HELP), protocols = load(K_PROTOCOLS);
        page.addView(section("把你的细胞养成一篇日记。", "Cell × Protocol × Execution × Outcome × People × Feedback"));

        LinearLayout stats = horizontal();
        stats.addView(stat("Cell", countActiveCells(cells)));
        stats.addView(stat("记录", records.length()));
        stats.addView(stat("求助", helps.length()));
        stats.addView(stat("Protocol", protocols.length()));
        page.addView(stats);

        page.addView(section("快速开始", "实验现场优先，所有核心数据默认只保存在本机。"));
        page.addView(action("＋ 建立 Cell", v -> showAddCellDialog()));
        page.addView(action("＋ 补录历史记录", v -> chooseCellForRecord(true)));
        page.addView(action("🔬 查看最近记录", v -> openLatestRecord()));
        page.addView(action("🆘 查看待帮看", v -> { moduleSpinner.setSelection(2); showHelp(); }));
        page.addView(action("🧠 AI 实验助手", v -> { aiRecordId = latestRecordId(); moduleSpinner.setSelection(5); showAi(); }));

        JSONObject latest = latestRecord();
        if (latest != null) {
            page.addView(section("最近一次实验", "可继续拍照、补充 Outcome 或发起求助。"));
            page.addView(recordCard(latest, true));
        }
    }

    private void showCells() {
        clearPage();
        page.addView(section("Cell 生命周期", "一批 Cell 只建立一次；后续记录持续追加。支持补录过去日期。"));
        page.addView(action("＋ 建立新的 Cell", v -> showAddCellDialog()));
        JSONArray cells = load(K_CELLS);
        List<JSONObject> list = jsonList(cells);
        Collections.sort(list, (a,b) -> Long.compare(b.optLong("createdAt"), a.optLong("createdAt")));
        if (list.isEmpty()) page.addView(empty("还没有 Cell。建立第一批后，这里会形成连续培养时间线。"));
        for (JSONObject cell : list) {
            LinearLayout card = card();
            boolean archived = cell.optBoolean("archived", false);
            TextView t = text((archived ? "📦 " : "🧫 ") + cell.optString("name", "未命名 Cell"), 18, true);
            card.addView(t);
            card.addView(text(metaCell(cell), 13, false));
            LinearLayout row = horizontalScrollRow();
            row.addView(smallButton("打开时间线", v -> showCellDetail(cell.optString("id"))));
            row.addView(smallButton(archived ? "恢复" : "归档", v -> toggleArchive(cell.optString("id"))));
            card.addView(row);
            page.addView(card);
        }
    }

    private void showCellDetail(String cellId) {
        clearPage();
        JSONObject cell = findById(load(K_CELLS), cellId);
        if (cell == null) { showCells(); return; }
        Button back = smallButton("← 返回 Cell", v -> showCells());
        page.addView(back);
        page.addView(section(cell.optString("name", "Cell"), metaCell(cell)));
        LinearLayout actions = horizontalScrollRow();
        actions.addView(smallButton("＋ 今日记录", v -> showAddRecordDialog(cellId, false, null)));
        actions.addView(smallButton("＋ 补录过去", v -> showAddRecordDialog(cellId, true, null)));
        actions.addView(smallButton("📤 分享成长", v -> shareCell(cellId)));
        actions.addView(smallButton("🔬 前后对比", v -> compareForCell(cellId)));
        page.addView(actions);

        List<JSONObject> records = recordsForCell(cellId);
        Collections.sort(records, (a,b) -> Long.compare(b.optLong("at"), a.optLong("at")));
        if (records.isEmpty()) page.addView(empty("还没有培养记录。今天的基础信息会在以后记录中继续复用。"));
        for (JSONObject record : records) page.addView(recordCard(record, false));
    }

    private LinearLayout recordCard(JSONObject r, boolean compact) {
        LinearLayout card = card();
        JSONObject cell = findById(load(K_CELLS), r.optString("cellId"));
        String cellName = cell == null ? "未知 Cell" : cell.optString("name", "Cell");
        card.addView(text("🔬 " + cellName + " · " + displayDate.format(new Date(r.optLong("at", System.currentTimeMillis()))), 16, true));
        String summary = "汇合度 " + fallback(r.optString("confluence"), "—") +
                " · " + fallback(r.optString("status"), "未标记状态") +
                "\n操作：" + fallback(r.optString("operations"), "观察/拍照") +
                "\n形态：" + fallback(r.optString("morphology"), "—");
        if (!TextUtils.isEmpty(r.optString("plateSpec"))) summary += "\n孔板：" + r.optString("plateSpec") + " " + r.optString("wells");
        if (!TextUtils.isEmpty(r.optString("notes"))) summary += "\n备注：" + r.optString("notes");
        if (!TextUtils.isEmpty(r.optString("nextAction"))) summary += "\n下一步：" + r.optString("nextAction");
        card.addView(text(summary, 13, false));
        String uriString = r.optString("imageUri");
        if (!compact && !TextUtils.isEmpty(uriString)) {
            try {
                ImageView image = new ImageView(this);
                image.setAdjustViewBounds(true);
                image.setMaxHeight(dp(280));
                image.setScaleType(ImageView.ScaleType.CENTER_CROP);
                image.setImageURI(Uri.parse(uriString));
                LinearLayout.LayoutParams ip = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(210));
                ip.setMargins(0, dp(8), 0, dp(8));
                card.addView(image, ip);
            } catch (Exception ignored) {}
        }
        LinearLayout row = horizontalScrollRow();
        row.addView(smallButton("📷 拍照", v -> startCamera(r.optString("id"))));
        row.addView(smallButton("🖼 相册", v -> startGallery(r.optString("id"))));
        row.addView(smallButton("🆘 帮我看看", v -> createHelpForRecord(r.optString("id"))));
        row.addView(smallButton("🧠 AI", v -> { aiRecordId = r.optString("id"); moduleSpinner.setSelection(5); showAi(); }));
        row.addView(smallButton("分享", v -> shareRecord(r.optString("id"))));
        card.addView(row);
        return card;
    }

    private void showHelp() {
        clearPage();
        page.addView(section("帮我看看", "问题不是一张孤立图片：保留 Cell / Record 上下文、同行判断、实际操作与后来 Outcome。"));
        JSONArray helps = load(K_HELP);
        List<JSONObject> list = jsonList(helps);
        Collections.sort(list, (a,b) -> Long.compare(b.optLong("createdAt"), a.optLong("createdAt")));
        if (list.isEmpty()) page.addView(empty("还没有 Help Case。可从任意实验记录点击“帮我看看”。"));
        for (JSONObject h : list) {
            LinearLayout card = card();
            JSONObject cell = findById(load(K_CELLS), h.optString("cellId"));
            String name = cell == null ? "Cell" : cell.optString("name", "Cell");
            boolean resolved = h.optBoolean("resolved", false);
            card.addView(text((resolved ? "✅ " : "🆘 ") + name + "：" + h.optString("problem", "需要帮看"), 16, true));
            String body = "判断：" + fallback(h.optString("judgement"), "尚无") +
                    "\n建议：" + fallback(h.optString("suggestion"), "尚无") +
                    "\n经验：" + fallback(h.optString("response"), "尚无") +
                    "\nOutcome：" + fallback(h.optString("outcome"), "待补充");
            card.addView(text(body, 13, false));
            LinearLayout row = horizontalScrollRow();
            row.addView(smallButton("添加同行反馈", v -> showHelpResponseDialog(h.optString("id"))));
            row.addView(smallButton("补 Outcome", v -> showOutcomeDialog(h.optString("id"))));
            row.addView(smallButton("发到课题组", v -> publishHelpToLab(h.optString("id"))));
            card.addView(row);
            page.addView(card);
        }
    }

    private void showLabs() {
        clearPage();
        page.addView(section("课题组实验记忆", "回答一次，整个组以后都能用。加入课题组不会自动公开所有 Cell。"));
        page.addView(action("＋ 创建本机课题组", v -> showCreateLabDialog()));
        JSONArray labs = load(K_LABS);
        if (labs.length() == 0) page.addView(empty("当前为离线实验端：可先在本机沉淀 Lab Knowledge；跨成员实时同步需统一身份后端。"));
        for (JSONObject lab : jsonList(labs)) {
            LinearLayout card = card();
            card.addView(text("👥 " + lab.optString("name", "课题组"), 17, true));
            card.addView(text("加入码：" + lab.optString("code", "------") + "\n已发布案例：" + lab.optJSONArray("helpIds").length(), 13, false));
            JSONArray ids = lab.optJSONArray("helpIds");
            if (ids != null) {
                for (int i=0; i<ids.length(); i++) {
                    JSONObject h = findById(load(K_HELP), ids.optString(i));
                    if (h != null) card.addView(text("• " + (h.optBoolean("resolved") ? "已解决：" : "待帮看：") + h.optString("problem"), 12, false));
                }
            }
            page.addView(card);
        }
    }

    private void showProtocols() {
        clearPage();
        page.addView(section("Protocol 知识库", "创建 → 版本 / Fork → 执行 → Outcome。把“怎么做”和“做完怎样”绑在一起。"));
        page.addView(action("＋ 新建 Protocol", v -> showProtocolDialog(null)));
        JSONArray protocols = load(K_PROTOCOLS);
        if (protocols.length() == 0) page.addView(empty("还没有 Protocol。可以从实验经验开始写第一份。"));
        for (JSONObject p : jsonList(protocols)) {
            LinearLayout card = card();
            card.addView(text("📘 " + p.optString("title", "未命名 Protocol"), 17, true));
            card.addView(text("标签：" + fallback(p.optString("tags"), "—") + "\n步骤：\n" + fallback(p.optString("steps"), "—") + "\n执行 Outcome：" + fallback(p.optString("executionOutcome"), "尚未记录"), 13, false));
            LinearLayout row = horizontalScrollRow();
            row.addView(smallButton("Fork", v -> forkProtocol(p.optString("id"))));
            row.addView(smallButton("记录执行结果", v -> protocolOutcome(p.optString("id"))));
            card.addView(row);
            page.addView(card);
        }
    }

    private void showAi() {
        clearPage();
        page.addView(section("AI 实验助手", "AI 只在你主动发送后接收选定上下文；图片必须再次勾选授权，不会因为进入页面自动上传。"));
        JSONObject record = aiRecordId == null ? null : findById(load(K_RECORDS), aiRecordId);
        if (record == null) {
            record = latestRecord();
            aiRecordId = record == null ? null : record.optString("id");
        }
        final JSONObject contextRecord = record;
        String context = contextRecord == null ? "当前未选择记录。" : buildRecordContext(contextRecord);
        TextView contextView = text(context, 12, false);
        contextView.setTextColor(Color.rgb(75, 91, 84));
        page.addView(cardWith(contextView));

        EditText question = input("例如：根据这次记录，哪些信息值得继续观察？", true);
        page.addView(question);
        CheckBox includeImage = new CheckBox(this);
        includeImage.setText("本次请求明确附带当前显微图片（若有）");
        includeImage.setChecked(false);
        page.addView(includeImage);
        TextView answer = text("", 14, false);
        page.addView(action("发送给 AI", v -> {
            if (TextUtils.isEmpty(question.getText().toString().trim())) { toast("先输入问题"); return; }
            sendAi(question.getText().toString().trim(), contextRecord, includeImage.isChecked(), answer);
        }));
        page.addView(cardWith(answer));
        page.addView(action("配置 AI 服务", v -> { moduleSpinner.setSelection(7); showSettings(); }));
    }

    private void showTools() {
        clearPage();
        page.addView(section("搜索 / 比较 / 备份", "数据属于用户：可搜索、CSV 导出、JSON 全量备份与恢复。"));
        EditText q = input("搜索 Cell、操作、孔板、备注、Help、Protocol", false);
        page.addView(q);
        LinearLayout results = new LinearLayout(this);
        results.setOrientation(LinearLayout.VERTICAL);
        page.addView(action("搜索", v -> renderSearch(q.getText().toString().trim(), results)));
        page.addView(results);
        page.addView(action("🔬 两条记录并排比较", v -> showCompareDialog()));
        page.addView(action("📤 导出完整 JSON 备份", v -> shareText("显微日记完整备份.json", backupJson().toString())));
        page.addView(action("📊 导出记录 CSV", v -> shareText("显微日记记录.csv", recordsCsv())));
        page.addView(action("📥 从 JSON 恢复", v -> showImportDialog()));
        page.addView(action("🧩 常用记录模板", v -> showTemplatesDialog()));
    }

    private void showSettings() {
        clearPage();
        page.addView(section("设置与数据边界", "完整版默认本地优先。AI 与未来云同步都必须由用户主动配置或授权。"));

        EditText endpoint = input("AI Endpoint", false);
        endpoint.setText(prefs.getString("aiEndpoint", "https://tokenhub.tencentmaas.com/v1/chat/completions"));
        EditText model = input("AI Model", false);
        model.setText(prefs.getString("aiModel", "deepseek/deepseek-v4-flash-vision-exp"));
        EditText key = input("AI API Key（仅存本机）", false);
        key.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        key.setText(prefs.getString("aiKey", ""));
        page.addView(label("AI 服务（OpenAI-compatible chat/completions）"));
        page.addView(endpoint); page.addView(model); page.addView(key);
        page.addView(action("保存 AI 配置", v -> {
            prefs.edit().putString("aiEndpoint", endpoint.getText().toString().trim())
                    .putString("aiModel", model.getText().toString().trim())
                    .putString("aiKey", key.getText().toString().trim()).apply();
            toast("已保存在本机");
        }));

        page.addView(section("隐私与数据", "本版不自动上传图片、不自动把同行回复当作 AI 真值，也不把 API Key 写进仓库。"));
        page.addView(action("查看隐私说明", v -> showPrivacyText()));
        page.addView(action("复制完整备份到剪贴板", v -> copy(backupJson().toString())));
        page.addView(action("清空本机实验数据", v -> confirmClearData()));
        page.addView(section("商业发行", "v2.0.0-full · 完整离线版。APK 本身可作为付费交付；若以后做账号授权、订阅、云端统一身份或多人社区，需要独立服务端，不能把商家密钥硬编码在 APK 中。"));
    }

    private void showAddCellDialog() {
        LinearLayout form = form();
        EditText name = input("Cell 名称 *", false), alias = input("别名", false), passage = input("Passage，例如 P7", false),
                medium = input("培养基", false), group = input("实验分组", false), condition = input("培养条件，例如 37°C / 5% CO₂", false);
        addAll(form, name, alias, passage, medium, group, condition);
        new AlertDialog.Builder(this).setTitle("建立 Cell").setView(wrap(form))
                .setNegativeButton("取消", null)
                .setPositiveButton("保存", (d,w) -> {
                    if (TextUtils.isEmpty(name.getText().toString().trim())) { toast("Cell 名称不能为空"); return; }
                    JSONObject o = new JSONObject();
                    put(o,"id",uuid()); put(o,"name",name.getText()); put(o,"alias",alias.getText()); put(o,"passage",passage.getText());
                    put(o,"medium",medium.getText()); put(o,"group",group.getText()); put(o,"condition",condition.getText()); put(o,"archived",false); put(o,"createdAt",System.currentTimeMillis());
                    append(K_CELLS,o); moduleSpinner.setSelection(1); showCells();
                }).show();
    }

    private void showAddRecordDialog(String cellId, boolean backdate, JSONObject template) {
        JSONObject cell = findById(load(K_CELLS), cellId);
        if (cell == null) return;
        LinearLayout form = form();
        EditText at = input("日期时间 yyyy-MM-dd HH:mm", false);
        at.setText(displayDate.format(new Date()));
        EditText confluence = input("汇合度，例如 70%", false);
        EditText morphology = input("形态 / morphology", false);
        EditText status = input("总体状态", false);
        EditText operations = input("有序操作，例如 传代 → 铺板", false);
        EditText plateSpec = input("孔板规格，例如 24-well", false);
        EditText wells = input("孔位，例如 A1-A3", false);
        EditText plateId = input("共享孔板编号", false);
        EditText density = input("接种密度", false);
        EditText volume = input("每孔体积", false);
        EditText notes = input("备注", true);
        EditText next = input("下一步安排", false);
        if (template != null) {
            operations.setText(template.optString("operations")); morphology.setText(template.optString("morphology")); notes.setText(template.optString("notes")); next.setText(template.optString("nextAction"));
        }
        addAll(form, at, confluence, morphology, status, operations, plateSpec, wells, plateId, density, volume, notes, next);
        String title = backdate ? "补录过去的细胞信息" : "新增今日记录";
        new AlertDialog.Builder(this).setTitle(title + " · " + cell.optString("name")).setView(wrap(form))
                .setNegativeButton("取消", null)
                .setPositiveButton("保存", (d,w) -> {
                    JSONObject o = new JSONObject();
                    put(o,"id",uuid()); put(o,"cellId",cellId); put(o,"at",parseDate(at.getText().toString())); put(o,"confluence",confluence.getText());
                    put(o,"morphology",morphology.getText()); put(o,"status",status.getText()); put(o,"operations",operations.getText()); put(o,"plateSpec",plateSpec.getText());
                    put(o,"wells",wells.getText()); put(o,"plateId",plateId.getText()); put(o,"seedingDensity",density.getText()); put(o,"volumePerWell",volume.getText());
                    put(o,"notes",notes.getText()); put(o,"nextAction",next.getText()); put(o,"imageUri",""); put(o,"createdAt",System.currentTimeMillis());
                    append(K_RECORDS,o); showCellDetail(cellId);
                }).show();
    }

    private void chooseCellForRecord(boolean backdate) {
        JSONArray cells = load(K_CELLS);
        List<JSONObject> active = new ArrayList<>();
        for (JSONObject c : jsonList(cells)) if (!c.optBoolean("archived", false)) active.add(c);
        if (active.isEmpty()) { toast("先建立一个 Cell"); showAddCellDialog(); return; }
        String[] names = new String[active.size()];
        for (int i=0;i<active.size();i++) names[i]=active.get(i).optString("name");
        new AlertDialog.Builder(this).setTitle("选择 Cell").setItems(names,(d,which)->showAddRecordDialog(active.get(which).optString("id"),backdate,null)).show();
    }

    private void createHelpForRecord(String recordId) {
        JSONObject record = findById(load(K_RECORDS), recordId);
        if (record == null) return;
        EditText problem = input("现在最想让别人判断什么？", true);
        new AlertDialog.Builder(this).setTitle("帮我看看").setView(problem).setNegativeButton("取消",null)
                .setPositiveButton("建立 Help Case",(d,w)->{
                    JSONObject h = new JSONObject(); put(h,"id",uuid()); put(h,"recordId",recordId); put(h,"cellId",record.optString("cellId"));
                    put(h,"problem",problem.getText()); put(h,"judgement",""); put(h,"suggestion",""); put(h,"response",""); put(h,"outcome",""); put(h,"resolved",false); put(h,"createdAt",System.currentTimeMillis());
                    append(K_HELP,h); moduleSpinner.setSelection(2); showHelp();
                }).show();
    }

    private void showHelpResponseDialog(String helpId) {
        LinearLayout form = form();
        Spinner judgement = new Spinner(this);
        judgement.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_spinner_dropdown_item, new String[]{"看起来正常","建议继续观察","我觉得有异常","信息不足 / 无法判断"}));
        EditText suggestion=input("建议标签 / 下一步",false), response=input("自由经验 / 说明",true);
        addAll(form,judgement,suggestion,response);
        new AlertDialog.Builder(this).setTitle("结构化同行反馈").setView(wrap(form)).setNegativeButton("取消",null).setPositiveButton("保存",(d,w)->{
            updateById(K_HELP,helpId,o->{put(o,"judgement",judgement.getSelectedItem().toString());put(o,"suggestion",suggestion.getText());put(o,"response",response.getText());}); showHelp();
        }).show();
    }

    private void showOutcomeDialog(String helpId) {
        EditText outcome=input("你实际做了什么？后来怎么样了？",true);
        new AlertDialog.Builder(this).setTitle("补充 Outcome").setView(outcome).setNegativeButton("取消",null).setPositiveButton("保存并标记已解决",(d,w)->{
            updateById(K_HELP,helpId,o->{put(o,"outcome",outcome.getText());put(o,"resolved",true);}); showHelp();
        }).show();
    }

    private void showCreateLabDialog() {
        EditText name=input("课题组名称",false);
        new AlertDialog.Builder(this).setTitle("创建课题组").setView(name).setNegativeButton("取消",null).setPositiveButton("创建",(d,w)->{
            JSONObject lab=new JSONObject(); put(lab,"id",uuid()); put(lab,"name",name.getText()); put(lab,"code",String.valueOf(100000 + new java.util.Random().nextInt(900000))); try{lab.put("helpIds",new JSONArray());}catch(Exception ignored){} put(lab,"createdAt",System.currentTimeMillis()); append(K_LABS,lab); showLabs();
        }).show();
    }

    private void publishHelpToLab(String helpId) {
        JSONArray labs=load(K_LABS);
        if(labs.length()==0){toast("先创建一个课题组");showCreateLabDialog();return;}
        String[] names=new String[labs.length()]; for(int i=0;i<labs.length();i++) names[i]=labs.optJSONObject(i).optString("name");
        new AlertDialog.Builder(this).setTitle("发布到课题组").setItems(names,(d,which)->{
            JSONObject lab=labs.optJSONObject(which); JSONArray ids=lab.optJSONArray("helpIds"); if(ids==null) ids=new JSONArray();
            boolean exists=false; for(int i=0;i<ids.length();i++) if(helpId.equals(ids.optString(i))) exists=true; if(!exists) ids.put(helpId); try{lab.put("helpIds",ids);}catch(Exception ignored){}
            save(K_LABS,labs); toast("已发布到“"+lab.optString("name")+"”");
        }).show();
    }

    private void showProtocolDialog(JSONObject source) {
        LinearLayout form=form(); EditText title=input("Protocol 标题",false),tags=input("标签",false),steps=input("步骤（建议每行一步）",true);
        if(source!=null){title.setText(source.optString("title")+" · Fork");tags.setText(source.optString("tags"));steps.setText(source.optString("steps"));}
        addAll(form,title,tags,steps);
        new AlertDialog.Builder(this).setTitle(source==null?"新建 Protocol":"Fork Protocol").setView(wrap(form)).setNegativeButton("取消",null).setPositiveButton("保存",(d,w)->{
            JSONObject p=new JSONObject(); put(p,"id",uuid());put(p,"title",title.getText());put(p,"tags",tags.getText());put(p,"steps",steps.getText());put(p,"sourceId",source==null?"":source.optString("id"));put(p,"executionOutcome","");put(p,"createdAt",System.currentTimeMillis());append(K_PROTOCOLS,p);showProtocols();
        }).show();
    }

    private void forkProtocol(String id){JSONObject p=findById(load(K_PROTOCOLS),id);if(p!=null)showProtocolDialog(p);}
    private void protocolOutcome(String id){EditText e=input("本次按此 Protocol 执行后发生了什么？",true);new AlertDialog.Builder(this).setTitle("执行 Outcome").setView(e).setNegativeButton("取消",null).setPositiveButton("保存",(d,w)->{updateById(K_PROTOCOLS,id,o->put(o,"executionOutcome",e.getText()));showProtocols();}).show();}

    private void showTemplatesDialog(){
        JSONArray templates=load(K_TEMPLATES); LinearLayout box=form();
        Button add=action("＋ 新建记录模板",v->showAddTemplateDialog()); box.addView(add);
        for(JSONObject t:jsonList(templates)){
            LinearLayout c=card();c.addView(text("🧩 "+t.optString("name"),16,true));c.addView(text("操作："+t.optString("operations")+"\n形态："+t.optString("morphology")+"\n备注："+t.optString("notes"),12,false));
            c.addView(smallButton("用于新的记录",v->chooseCellForTemplate(t)));box.addView(c);
        }
        new AlertDialog.Builder(this).setTitle("常用模板").setView(wrap(box)).setPositiveButton("关闭",null).show();
    }

    private void showAddTemplateDialog(){
        LinearLayout form=form();EditText name=input("模板名称",false),ops=input("默认操作",false),morph=input("默认 morphology",false),notes=input("默认备注",true),next=input("默认下一步",false);addAll(form,name,ops,morph,notes,next);
        new AlertDialog.Builder(this).setTitle("新建记录模板").setView(wrap(form)).setNegativeButton("取消",null).setPositiveButton("保存",(d,w)->{JSONObject t=new JSONObject();put(t,"id",uuid());put(t,"name",name.getText());put(t,"operations",ops.getText());put(t,"morphology",morph.getText());put(t,"notes",notes.getText());put(t,"nextAction",next.getText());append(K_TEMPLATES,t);toast("模板已保存");}).show();
    }

    private void chooseCellForTemplate(JSONObject template){JSONArray cells=load(K_CELLS);List<JSONObject> list=jsonList(cells);if(list.isEmpty()){toast("先建立 Cell");return;}String[] names=new String[list.size()];for(int i=0;i<list.size();i++)names[i]=list.get(i).optString("name");new AlertDialog.Builder(this).setTitle("选择 Cell").setItems(names,(d,w)->showAddRecordDialog(list.get(w).optString("id"),false,template)).show();}

    private void renderSearch(String query, LinearLayout results){
        results.removeAllViews(); if(TextUtils.isEmpty(query)){toast("输入关键词");return;} String q=query.toLowerCase(Locale.ROOT); int count=0;
        for(JSONObject c:jsonList(load(K_CELLS))){String hay=(c.optString("name")+" "+c.optString("alias")+" "+c.optString("group")+" "+c.optString("medium")).toLowerCase(Locale.ROOT);if(hay.contains(q)){results.addView(text("Cell · "+c.optString("name"),14,true));count++;}}
        for(JSONObject r:jsonList(load(K_RECORDS))){String hay=r.toString().toLowerCase(Locale.ROOT);if(hay.contains(q)){JSONObject c=findById(load(K_CELLS),r.optString("cellId"));results.addView(text("记录 · "+(c==null?"Cell":c.optString("name"))+" · "+displayDate.format(new Date(r.optLong("at"))),13,false));count++;}}
        for(JSONObject h:jsonList(load(K_HELP))){if(h.toString().toLowerCase(Locale.ROOT).contains(q)){results.addView(text("Help · "+h.optString("problem"),13,false));count++;}}
        for(JSONObject p:jsonList(load(K_PROTOCOLS))){if(p.toString().toLowerCase(Locale.ROOT).contains(q)){results.addView(text("Protocol · "+p.optString("title"),13,false));count++;}}
        if(count==0)results.addView(empty("没有匹配结果"));
    }

    private void showCompareDialog(){
        List<JSONObject> records=jsonList(load(K_RECORDS));Collections.sort(records,(a,b)->Long.compare(b.optLong("at"),a.optLong("at")));if(records.size()<2){toast("至少需要两条记录");return;}
        String[] labels=new String[records.size()];for(int i=0;i<records.size();i++){JSONObject r=records.get(i),c=findById(load(K_CELLS),r.optString("cellId"));labels[i]=(c==null?"Cell":c.optString("name"))+" · "+displayDate.format(new Date(r.optLong("at")));}
        LinearLayout form=form();Spinner a=new Spinner(this),b=new Spinner(this);ArrayAdapter<String> ad=new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,labels);a.setAdapter(ad);b.setAdapter(ad);if(records.size()>1)b.setSelection(1);addAll(form,a,b);
        new AlertDialog.Builder(this).setTitle("选择两条记录").setView(wrap(form)).setNegativeButton("取消",null).setPositiveButton("比较",(d,w)->showComparison(records.get(a.getSelectedItemPosition()),records.get(b.getSelectedItemPosition()))).show();
    }

    private void compareForCell(String cellId){List<JSONObject> records=recordsForCell(cellId);Collections.sort(records,(a,b)->Long.compare(b.optLong("at"),a.optLong("at")));if(records.size()<2){toast("这个 Cell 至少需要两条记录");return;}showComparison(records.get(1),records.get(0));}
    private void showComparison(JSONObject a,JSONObject b){String s="A · "+displayDate.format(new Date(a.optLong("at")))+"\n汇合度："+a.optString("confluence")+"\n形态："+a.optString("morphology")+"\n操作："+a.optString("operations")+"\n\nB · "+displayDate.format(new Date(b.optLong("at")))+"\n汇合度："+b.optString("confluence")+"\n形态："+b.optString("morphology")+"\n操作："+b.optString("operations");new AlertDialog.Builder(this).setTitle("前后 / 组间比较").setMessage(s).setPositiveButton("关闭",null).show();}

    private void startCamera(String recordId){pendingRecordId=recordId;if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.CAMERA},REQ_CAMERA_PERMISSION);return;}ContentValues values=new ContentValues();values.put(MediaStore.Images.Media.DISPLAY_NAME,"cell_diary_"+System.currentTimeMillis()+".jpg");values.put(MediaStore.Images.Media.MIME_TYPE,"image/jpeg");pendingCameraUri=getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI,values);if(pendingCameraUri==null){toast("无法创建图片文件");return;}Intent i=new Intent(MediaStore.ACTION_IMAGE_CAPTURE);i.putExtra(MediaStore.EXTRA_OUTPUT,pendingCameraUri);startActivityForResult(i,REQ_CAMERA);}
    private void startGallery(String recordId){pendingRecordId=recordId;Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.setType("image/*");i.addCategory(Intent.CATEGORY_OPENABLE);i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);startActivityForResult(i,REQ_GALLERY);}

    @Override public void onRequestPermissionsResult(int requestCode,String[] permissions,int[] grantResults){super.onRequestPermissionsResult(requestCode,permissions,grantResults);if(requestCode==REQ_CAMERA_PERMISSION&&grantResults.length>0&&grantResults[0]==PackageManager.PERMISSION_GRANTED&&pendingRecordId!=null)startCamera(pendingRecordId);}
    @Override protected void onActivityResult(int requestCode,int resultCode,Intent data){super.onActivityResult(requestCode,resultCode,data);if(resultCode!=RESULT_OK)return;if(requestCode==REQ_CAMERA&&pendingCameraUri!=null){attachImage(pendingRecordId,pendingCameraUri);pendingCameraUri=null;}else if(requestCode==REQ_GALLERY&&data!=null&&data.getData()!=null){Uri uri=data.getData();try{getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}attachImage(pendingRecordId,uri);}}
    private void attachImage(String recordId,Uri uri){if(recordId==null||uri==null)return;updateById(K_RECORDS,recordId,o->put(o,"imageUri",uri.toString()));JSONObject r=findById(load(K_RECORDS),recordId);toast("图片已关联到记录");if(r!=null)showCellDetail(r.optString("cellId"));}

    private void sendAi(String question, JSONObject record, boolean includeImage, TextView answerView){
        String endpoint=prefs.getString("aiEndpoint","https://tokenhub.tencentmaas.com/v1/chat/completions");String model=prefs.getString("aiModel","deepseek/deepseek-v4-flash-vision-exp");String key=prefs.getString("aiKey","");
        if(TextUtils.isEmpty(key)){toast("先在设置里填写自己的 AI API Key");return;} answerView.setText("正在分析…");
        aiExecutor.submit(()->{
            try{
                JSONObject body=new JSONObject();body.put("model",model);body.put("stream",false);body.put("temperature",0.2);body.put("max_tokens",1400);
                JSONArray messages=new JSONArray();messages.put(new JSONObject().put("role","system").put("content","你是显微日记科研记录助手。请区分记录事实、推测和建议验证；不要把同行意见当作真值；不要给出医学诊断。"));
                String context=record==null?"未选择实验上下文":buildRecordContext(record);
                if(includeImage&&record!=null&&!TextUtils.isEmpty(record.optString("imageUri"))){
                    String dataUrl=imageDataUrl(Uri.parse(record.optString("imageUri")));JSONArray content=new JSONArray();content.put(new JSONObject().put("type","text").put("text","CONTEXT:\n"+context+"\n\nQUESTION:\n"+question));content.put(new JSONObject().put("type","image_url").put("image_url",new JSONObject().put("url",dataUrl)));messages.put(new JSONObject().put("role","user").put("content",content));
                }else messages.put(new JSONObject().put("role","user").put("content","CONTEXT:\n"+context+"\n\nQUESTION:\n"+question));
                body.put("messages",messages);
                HttpURLConnection conn=(HttpURLConnection)new URL(endpoint).openConnection();conn.setRequestMethod("POST");conn.setConnectTimeout(20000);conn.setReadTimeout(60000);conn.setDoOutput(true);conn.setRequestProperty("Content-Type","application/json");conn.setRequestProperty("Authorization","Bearer "+key);
                try(OutputStream os=conn.getOutputStream()){os.write(body.toString().getBytes(StandardCharsets.UTF_8));}
                int code=conn.getResponseCode();InputStream in=code>=200&&code<300?conn.getInputStream():conn.getErrorStream();String raw=readAll(in);if(code<200||code>=300)throw new Exception("AI 服务返回 "+code+"："+raw.substring(0,Math.min(300,raw.length())));
                JSONObject resp=new JSONObject(raw);String answer=extractAiText(resp);if(TextUtils.isEmpty(answer))answer="AI 返回为空。";String finalAnswer=answer;runOnUiThread(()->answerView.setText(finalAnswer));
            }catch(Exception e){runOnUiThread(()->answerView.setText("AI 请求失败："+e.getMessage()));}
        });
    }

    private String imageDataUrl(Uri uri)throws Exception{try(InputStream in=getContentResolver().openInputStream(uri)){if(in==null)throw new Exception("无法读取图片");ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n,total=0;while((n=in.read(buf))!=-1){total+=n;if(total>4*1024*1024)throw new Exception("图片超过 4MB，请先压缩后再发送给 AI");out.write(buf,0,n);}return "data:image/jpeg;base64,"+Base64.encodeToString(out.toByteArray(),Base64.NO_WRAP);}}
    private String extractAiText(JSONObject resp){JSONArray choices=resp.optJSONArray("choices");if(choices!=null&&choices.length()>0){JSONObject msg=choices.optJSONObject(0).optJSONObject("message");if(msg!=null){Object c=msg.opt("content");if(c instanceof String)return ((String)c).trim();if(c instanceof JSONArray){StringBuilder sb=new StringBuilder();JSONArray a=(JSONArray)c;for(int i=0;i<a.length();i++){JSONObject part=a.optJSONObject(i);if(part!=null)sb.append(part.optString("text"));}return sb.toString().trim();}}}return resp.optString("output_text","").trim();}

    private void shareCell(String cellId){JSONObject c=findById(load(K_CELLS),cellId);if(c==null)return;StringBuilder sb=new StringBuilder("🌱 显微日记 · ").append(c.optString("name")).append("\n").append(metaCell(c)).append("\n\n");List<JSONObject> rs=recordsForCell(cellId);Collections.sort(rs,Comparator.comparingLong(o->o.optLong("at")));for(JSONObject r:rs)sb.append(displayDate.format(new Date(r.optLong("at")))).append(" · ").append(fallback(r.optString("operations"),"观察")).append(" · 汇合度 ").append(fallback(r.optString("confluence"),"—")).append("\n");sb.append("\n把你的细胞养成一篇日记。");shareText("显微日记成长分享",sb.toString());}
    private void shareRecord(String id){JSONObject r=findById(load(K_RECORDS),id);if(r!=null)shareText("显微日记实验记录",buildRecordContext(r));}
    private String buildRecordContext(JSONObject r){JSONObject c=findById(load(K_CELLS),r.optString("cellId"));return "Cell: "+(c==null?"未知":c.optString("name"))+"\nPassage: "+(c==null?"":c.optString("passage"))+"\n培养条件: "+(c==null?"":c.optString("condition"))+"\n时间: "+displayDate.format(new Date(r.optLong("at")))+"\n汇合度: "+r.optString("confluence")+"\n形态: "+r.optString("morphology")+"\n状态: "+r.optString("status")+"\n操作: "+r.optString("operations")+"\n孔板: "+r.optString("plateSpec")+" "+r.optString("wells")+"\n备注: "+r.optString("notes")+"\n下一步: "+r.optString("nextAction");}

    private JSONObject backupJson(){JSONObject o=new JSONObject();try{o.put("schemaVersion","cell-diary-android-full-1");o.put("exportedAt",System.currentTimeMillis());o.put(K_CELLS,load(K_CELLS));o.put(K_RECORDS,load(K_RECORDS));o.put(K_HELP,load(K_HELP));o.put(K_LABS,load(K_LABS));o.put(K_PROTOCOLS,load(K_PROTOCOLS));o.put(K_TEMPLATES,load(K_TEMPLATES));}catch(Exception ignored){}return o;}
    private String recordsCsv(){StringBuilder sb=new StringBuilder("cell,date,passage,group,confluence,status,morphology,operations,plate,wells,plateId,seedingDensity,volumePerWell,notes,nextAction\n");for(JSONObject r:jsonList(load(K_RECORDS))){JSONObject c=findById(load(K_CELLS),r.optString("cellId"));String[] vals={c==null?"":c.optString("name"),displayDate.format(new Date(r.optLong("at"))),c==null?"":c.optString("passage"),c==null?"":c.optString("group"),r.optString("confluence"),r.optString("status"),r.optString("morphology"),r.optString("operations"),r.optString("plateSpec"),r.optString("wells"),r.optString("plateId"),r.optString("seedingDensity"),r.optString("volumePerWell"),r.optString("notes"),r.optString("nextAction")};for(int i=0;i<vals.length;i++){if(i>0)sb.append(',');sb.append(csv(vals[i]));}sb.append('\n');}return sb.toString();}
    private String csv(String s){return "\""+(s==null?"":s.replace("\"","\"\""))+"\"";}

    private void showImportDialog(){EditText e=input("粘贴显微日记 JSON 备份",true);e.setMinLines(8);new AlertDialog.Builder(this).setTitle("恢复备份").setView(e).setNegativeButton("取消",null).setPositiveButton("验证并恢复",(d,w)->{try{JSONObject o=new JSONObject(e.getText().toString());for(String k:new String[]{K_CELLS,K_RECORDS,K_HELP,K_LABS,K_PROTOCOLS,K_TEMPLATES}){JSONArray a=o.optJSONArray(k);if(a!=null)save(k,a);}toast("恢复完成");showDashboard();}catch(Exception ex){toast("JSON 无法解析："+ex.getMessage());}}).show();}
    private void confirmClearData(){new AlertDialog.Builder(this).setTitle("清空本机实验数据？").setMessage("此操作不可撤销。建议先导出完整 JSON 备份。AI 配置与隐私确认不会清除。").setNegativeButton("取消",null).setPositiveButton("确认清空",(d,w)->{for(String k:new String[]{K_CELLS,K_RECORDS,K_HELP,K_LABS,K_PROTOCOLS,K_TEMPLATES})prefs.edit().remove(k).apply();toast("本机实验数据已清空");showDashboard();}).show();}

    private void toggleArchive(String id){updateById(K_CELLS,id,o->put(o,"archived",!o.optBoolean("archived",false)));showCells();}
    private void openLatestRecord(){JSONObject r=latestRecord();if(r==null){toast("还没有实验记录");return;}showCellDetail(r.optString("cellId"));}
    private JSONObject latestRecord(){List<JSONObject> list=jsonList(load(K_RECORDS));if(list.isEmpty())return null;return Collections.max(list,Comparator.comparingLong(o->o.optLong("at")));}
    private String latestRecordId(){JSONObject r=latestRecord();return r==null?null:r.optString("id");}
    private int countActiveCells(JSONArray a){int n=0;for(JSONObject c:jsonList(a))if(!c.optBoolean("archived",false))n++;return n;}
    private List<JSONObject> recordsForCell(String id){List<JSONObject> out=new ArrayList<>();for(JSONObject r:jsonList(load(K_RECORDS)))if(id.equals(r.optString("cellId")))out.add(r);return out;}

    private JSONArray load(String key){try{return new JSONArray(prefs.getString(key,"[]"));}catch(Exception e){return new JSONArray();}}
    private void save(String key,JSONArray arr){prefs.edit().putString(key,arr.toString()).apply();}
    private void append(String key,JSONObject o){JSONArray a=load(key);a.put(o);save(key,a);}
    private JSONObject findById(JSONArray a,String id){if(id==null)return null;for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(o!=null&&id.equals(o.optString("id")))return o;}return null;}
    private interface Mutator{void apply(JSONObject o);} private void updateById(String key,String id,Mutator m){JSONArray a=load(key);for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(o!=null&&id.equals(o.optString("id"))){m.apply(o);break;}}save(key,a);}
    private List<JSONObject> jsonList(JSONArray a){List<JSONObject> out=new ArrayList<>();for(int i=0;i<a.length();i++){JSONObject o=a.optJSONObject(i);if(o!=null)out.add(o);}return out;}
    private void put(JSONObject o,String k,Object v){try{o.put(k,v instanceof CharSequence?v.toString().trim():v);}catch(Exception ignored){}}

    private void showPrivacyConsent(){new AlertDialog.Builder(this).setCancelable(false).setTitle("隐私与数据").setMessage("显微日记 Android 完整版默认将 Cell、实验记录和图片关联信息保存在本机。不会自动把显微图片或实验上下文发送给 AI；只有你主动点击并授权时才会发送选定内容。同行反馈不是天然真值。你可以随时导出 JSON 备份或清空数据。\n\n本应用用于科研记录与同行经验交流，不替代实验室 SOP、污染检测、正式科研定量或医学诊断。").setPositiveButton("同意并继续",(d,w)->prefs.edit().putBoolean("privacyAccepted",true).apply()).show();}
    private void showPrivacyText(){new AlertDialog.Builder(this).setTitle("隐私与数据说明").setMessage("• 默认本地优先，不自动上云。\n• 相机 / 相册仅在用户主动操作时调用。\n• AI 默认关闭，Key 由用户自行配置并只存本机。\n• AI 图片发送必须再次勾选授权。\n• API Key 不写入 APK 源码或仓库。\n• 数据可 JSON/CSV 导出。\n• 未来多人云同步、统一身份、公开社区应使用独立服务端和明确授权。\n• 科研内容不等于医学诊断。 ").setPositiveButton("知道了",null).show();}

    private void shareText(String subject,String text){Intent i=new Intent(Intent.ACTION_SEND);i.setType("text/plain");i.putExtra(Intent.EXTRA_SUBJECT,subject);i.putExtra(Intent.EXTRA_TEXT,text);startActivity(Intent.createChooser(i,"分享 / 保存"));}
    private void copy(String text){ClipboardManager cm=(ClipboardManager)getSystemService(CLIPBOARD_SERVICE);cm.setPrimaryClip(ClipData.newPlainText("显微日记备份",text));toast("已复制到剪贴板");}
    private String readAll(InputStream in)throws Exception{if(in==null)return"";try(InputStream x=in;ByteArrayOutputStream out=new ByteArrayOutputStream()){byte[] b=new byte[8192];int n;while((n=x.read(b))!=-1)out.write(b,0,n);return out.toString(StandardCharsets.UTF_8.name());}}
    private long parseDate(String s){try{return displayDate.parse(s.trim()).getTime();}catch(Exception e){return System.currentTimeMillis();}}
    private String uuid(){return UUID.randomUUID().toString();}
    private String fallback(String s,String f){return TextUtils.isEmpty(s)?f:s;}
    private String metaCell(JSONObject c){return "Passage " + fallback(c.optString("passage"),"—") + " · " + fallback(c.optString("group"),"未分组") + "\n培养基：" + fallback(c.optString("medium"),"—") + " · 条件：" + fallback(c.optString("condition"),"—");}

    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView text(String s,int sp,boolean bold){TextView t=new TextView(this);t.setText(s);t.setTextSize(sp);t.setTextColor(Color.rgb(30,48,40));t.setLineSpacing(0,1.15f);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);t.setPadding(0,dp(3),0,dp(3));return t;}
    private TextView label(String s){TextView t=text(s,14,true);t.setPadding(0,dp(10),0,dp(4));return t;}
    private LinearLayout section(String title,String sub){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(2),dp(10),dp(2),dp(10));l.addView(text(title,19,true));TextView s=text(sub,12,false);s.setTextColor(Color.rgb(86,108,98));l.addView(s);return l;}
    private TextView empty(String s){TextView t=text(s,13,false);t.setGravity(Gravity.CENTER);t.setPadding(dp(16),dp(28),dp(16),dp(28));t.setTextColor(Color.rgb(105,120,113));return t;}
    private LinearLayout card(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(14),dp(12),dp(14),dp(12));GradientDrawable bg=new GradientDrawable();bg.setColor(Color.WHITE);bg.setCornerRadius(dp(14));bg.setStroke(dp(1),Color.rgb(222,232,226));l.setBackground(bg);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT);p.setMargins(0,dp(6),0,dp(6));l.setLayoutParams(p);return l;}
    private LinearLayout cardWith(View v){LinearLayout c=card();c.addView(v);return c;}
    private LinearLayout stat(String name,int value){LinearLayout l=card();l.setGravity(Gravity.CENTER);l.addView(text(String.valueOf(value),22,true));l.addView(text(name,11,false));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(0,ViewGroup.LayoutParams.WRAP_CONTENT,1);p.setMargins(dp(3),dp(3),dp(3),dp(3));l.setLayoutParams(p);return l;}
    private LinearLayout horizontal(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.HORIZONTAL);return l;}
    private LinearLayout horizontalScrollRow(){LinearLayout row=new LinearLayout(this);row.setOrientation(LinearLayout.HORIZONTAL);HorizontalScrollView sc=new HorizontalScrollView(this);sc.setHorizontalScrollBarEnabled(false);sc.addView(row);LinearLayout wrapper=new LinearLayout(this);wrapper.setOrientation(LinearLayout.VERTICAL);wrapper.addView(sc,new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT));return row;}
    private Button action(String s,View.OnClickListener l){Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextSize(15);b.setOnClickListener(l);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,dp(50));p.setMargins(0,dp(4),0,dp(4));b.setLayoutParams(p);return b;}
    private Button smallButton(String s,View.OnClickListener l){Button b=new Button(this);b.setText(s);b.setAllCaps(false);b.setTextSize(12);b.setOnClickListener(l);LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT,dp(44));p.setMargins(0,dp(4),dp(6),dp(2));b.setLayoutParams(p);return b;}
    private EditText input(String hint,boolean multiline){EditText e=new EditText(this);e.setHint(hint);e.setTextSize(14);e.setSingleLine(!multiline);if(multiline){e.setMinLines(3);e.setGravity(Gravity.TOP);e.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_FLAG_MULTI_LINE);}LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,ViewGroup.LayoutParams.WRAP_CONTENT);p.setMargins(0,dp(3),0,dp(3));e.setLayoutParams(p);return e;}
    private LinearLayout form(){LinearLayout l=new LinearLayout(this);l.setOrientation(LinearLayout.VERTICAL);l.setPadding(dp(8),dp(4),dp(8),dp(4));return l;}
    private ScrollView wrap(View v){ScrollView s=new ScrollView(this);s.addView(v);s.setPadding(dp(6),0,dp(6),0);return s;}
    private void addAll(LinearLayout l,View... views){for(View v:views)l.addView(v);}
    private void toast(String s){Toast.makeText(this,s,Toast.LENGTH_SHORT).show();}
}
