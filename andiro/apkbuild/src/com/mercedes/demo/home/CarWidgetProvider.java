package com.mercedes.demo.home;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.TypefaceSpan;
import android.widget.RemoteViews;
import android.widget.Toast;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * 桌面小组件：奔驰车控卡片
 * 长按桌面 -> 组件 / 原子组件 -> 梅赛德斯-奔驰 即可添加
 *
 * 数据来源：App 内首页 / 我的-编辑资料 通过 https://app.local/__w 推上来（MainActivity.widgetSync），
 * 落到 SharedPreferences("car_widget")，本类只负责读出来渲染，
 * 因此续航、油量与 App 内显示始终一致。最后同步时间只在「真实同步」时写入，
 * 桌面按 updatePeriodMillis 自动 onUpdate 时沿用旧值，不会自己编时间。
 */
public class CarWidgetProvider extends AppWidgetProvider {

    public static final String ACTION_LOCK = "com.mercedes.demo.home.widget.LOCK";
    public static final String ACTION_DOOR = "com.mercedes.demo.home.widget.DOOR";
    public static final String ACTION_WINDOW = "com.mercedes.demo.home.widget.WINDOW";
    public static final String ACTION_ENGINE = "com.mercedes.demo.home.widget.ENGINE";

    private static final String PREFS = "car_widget";
    private static final String K_MODEL = "model";
    private static final String K_RANGE = "range";
    private static final String K_FUEL = "fuel";
    private static final String K_SYNC = "sync_at";

    private static final String DEFAULT_MODEL = "E 300 L 豪华型轿车";
    private static final int DEFAULT_RANGE = 167;
    private static final int DEFAULT_FUEL = 21;

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            appWidgetManager.updateAppWidget(id, buildViews(context));
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (ACTION_LOCK.equals(action)) {
            toast(context, "车辆已上锁");
            return;
        }
        if (ACTION_DOOR.equals(action)) {
            toast(context, "车门已解锁");
            return;
        }
        if (ACTION_WINDOW.equals(action)) {
            toast(context, "车窗已关闭");
            return;
        }
        if (ACTION_ENGINE.equals(action)) {
            toast(context, "发动机已远程启动");
            return;
        }
        super.onReceive(context, intent);
    }

    private static SharedPreferences sp(Context ctx) {
        return ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    /**
     * App 内把当前显示的车型 / 续航 / 油量推给小组件，并记为一次真实同步。
     * 传空串表示「沿用已存的值」。
     */
    public static void push(Context ctx, String model, String range, String fuel) {
        SharedPreferences.Editor e = sp(ctx).edit();
        if (model != null && model.trim().length() > 0) {
            e.putString(K_MODEL, model.trim());
        }
        Integer r = parseNum(range);
        if (r != null) e.putInt(K_RANGE, r);
        Integer f = parseNum(fuel);
        if (f != null) e.putInt(K_FUEL, clamp(f, 0, 100));
        e.putLong(K_SYNC, System.currentTimeMillis());
        e.apply();
        refresh(ctx);
    }

    /** 冷启动/回到前台：只把「最后同步时间」拨到当前，再刷新一遍 */
    public static void touchAndRefresh(Context ctx) {
        sp(ctx).edit().putLong(K_SYNC, System.currentTimeMillis()).apply();
        refresh(ctx);
    }

    /** 主动刷新所有已添加的小组件（不改同步时间） */
    public static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        ComponentName cn = new ComponentName(ctx, CarWidgetProvider.class);
        int[] ids = mgr.getAppWidgetIds(cn);
        if (ids == null || ids.length == 0) return;
        for (int id : ids) {
            mgr.updateAppWidget(id, buildViews(ctx));
        }
    }

    private static RemoteViews buildViews(Context ctx) {
        RemoteViews rv = new RemoteViews(ctx.getPackageName(), R.layout.widget_car);

        SharedPreferences p = sp(ctx);
        String model = p.getString(K_MODEL, DEFAULT_MODEL);
        if (model == null || model.trim().length() == 0) model = DEFAULT_MODEL;
        int range = clamp(p.getInt(K_RANGE, DEFAULT_RANGE), 0, 9999);
        int fuel = clamp(p.getInt(K_FUEL, DEFAULT_FUEL), 0, 100);
        long sync = p.getLong(K_SYNC, 0L);

        rv.setTextViewText(R.id.w_title, styledTitle(model));
        rv.setTextViewText(R.id.w_mileage, range + " 公里");
        rv.setTextViewText(R.id.w_batt, fuel + "%");
        rv.setTextViewText(R.id.w_sync, syncLabel(sync));

        rv.setOnClickPendingIntent(R.id.w_btn_lock, actionPi(ctx, ACTION_LOCK, 1));
        rv.setOnClickPendingIntent(R.id.w_btn_door, actionPi(ctx, ACTION_DOOR, 2));
        rv.setOnClickPendingIntent(R.id.w_btn_window, actionPi(ctx, ACTION_WINDOW, 3));
        rv.setOnClickPendingIntent(R.id.w_btn_engine, actionPi(ctx, ACTION_ENGINE, 4));
        rv.setOnClickPendingIntent(R.id.w_root, openAppPi(ctx));
        return rv;
    }

    private static PendingIntent actionPi(Context ctx, String action, int code) {
        Intent it = new Intent(ctx, CarWidgetProvider.class);
        it.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (android.os.Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getBroadcast(ctx, code, it, flags);
    }

    private static PendingIntent openAppPi(Context ctx) {
        Intent it = new Intent(ctx, MainActivity.class);
        it.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (android.os.Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(ctx, 100, it, flags);
    }

    /**
     * 拉丁字母部分用窄体（condensed），中文部分用细体（light），
     * 尽量贴近奔驰 App 卡片里的字重与字宽。
     */
    private static CharSequence styledTitle(String model) {
        try {
            SpannableString ss = new SpannableString(model);
            int i = 0;
            while (i < model.length() && model.charAt(i) < 0x2E80) i++;
            if (i > 0) {
                ss.setSpan(new TypefaceSpan("sans-serif-condensed"), 0, i,
                        Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
            if (i < model.length()) {
                ss.setSpan(new TypefaceSpan("sans-serif-light"), i, model.length(),
                        Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            }
            return ss;
        } catch (Exception e) {
            return model;
        }
    }

    private static String syncLabel(long millis) {
        long t = millis > 0 ? millis : System.currentTimeMillis();
        SimpleDateFormat f = new SimpleDateFormat("yyyy/MM/dd - HH:mm", Locale.getDefault());
        return "同步于 " + f.format(new Date(t));
    }

    /** 从 "167"、"167 公里"、"21%" 这类文本里抠出数字，抠不到返回 null */
    private static Integer parseNum(String s) {
        if (s == null) return null;
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c >= '0' && c <= '9') b.append(c);
            else if (b.length() > 0) break;
        }
        if (b.length() == 0 || b.length() > 4) return null;
        try {
            return Integer.valueOf(b.toString());
        } catch (Exception e) {
            return null;
        }
    }

    private static int clamp(int v, int lo, int hi) {
        return v < lo ? lo : (v > hi ? hi : v);
    }

    private static void toast(Context ctx, String msg) {
        Toast.makeText(ctx.getApplicationContext(), msg, Toast.LENGTH_SHORT).show();
    }
}
