package fr.dropicards.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Shader;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Locale;

/**
 * Widget de l'écran d'accueil (2027-01-02, porteur : point I4) : la valeur de la collection sans ouvrir l'app, sa variation
 * sur 7 jours et sa courbe. Android le réveille toutes les 6 heures (valeur_widget_info.xml) : il relit alors la valeur sur
 * le serveur avec son jeton (widget_value, tools/supabase/090_recap_dimanche.sql), qui n'ouvre rien d'autre du compte.
 */
public class ValeurWidget extends AppWidgetProvider {

    private static final int VERT = 0xFF3DDC84, ROUGE = 0xFFFF9B9B, GRIS = 0xFFC9D3EA;
    private static final long PAUSE = 60 * 60 * 1000L;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("dropicards_widget", Context.MODE_PRIVATE);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) dessiner(c, m, id);
        relire(c);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context c, AppWidgetManager m, int id, Bundle options) {
        dessiner(c, m, id);
    }

    static void dessinerTous(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, ValeurWidget.class))) dessiner(c, m, id);
    }

    private static JSONObject donnees(Context c) {
        try {
            String t = prefs(c).getString("donnees", null);
            return t == null ? null : new JSONObject(t);
        } catch (Exception e) {
            return null;
        }
    }

    /** Relecture en arrière-plan : au plus une fois par heure, 8 secondes d'attente au plus. */
    private void relire(Context c) {
        final JSONObject d = donnees(c);
        if (d == null || d.optString("jeton").isEmpty() || !d.optString("url").startsWith("https://")) return;
        if (System.currentTimeMillis() - prefs(c).getLong("lu", 0) < PAUSE) return;
        final Context app = c.getApplicationContext();
        final PendingResult fin = goAsync();
        new Thread(() -> {
            try {
                JSONObject r = lire(d);
                JSONObject now = donnees(app);
                // Déconnexion ou changement de compte pendant la lecture : la réponse n'est plus la bonne.
                if (r != null && now != null && d.optString("jeton").equals(now.optString("jeton"))) {
                    for (String k : new String[] { "v", "d7", "pts", "masque", "jour" }) if (r.has(k) && !r.isNull(k)) now.put(k, r.get(k));
                    prefs(app).edit().putString("donnees", now.toString()).putLong("lu", System.currentTimeMillis()).commit();
                    dessinerTous(app);
                }
            } catch (Exception e) {
                // Pas de réseau : la dernière valeur reste affichée avec sa date.
            } finally {
                fin.finish();
            }
        }).start();
    }

    private static JSONObject lire(JSONObject d) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL(d.getString("url") + "/rest/v1/rpc/widget_value").openConnection();
        try {
            h.setConnectTimeout(4000);
            h.setReadTimeout(4000);
            h.setRequestMethod("POST");
            h.setDoOutput(true);
            h.setRequestProperty("Content-Type", "application/json");
            h.setRequestProperty("apikey", d.optString("cle"));
            h.setRequestProperty("Authorization", "Bearer " + d.optString("cle"));
            h.getOutputStream().write(new JSONObject().put("p_token", d.getString("jeton")).toString().getBytes(StandardCharsets.UTF_8));
            if (h.getResponseCode() != 200) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[2048];
            try (InputStream in = h.getInputStream()) {
                int n;
                while ((n = in.read(b)) > 0 && out.size() < 20000) out.write(b, 0, n);
            }
            String t = out.toString("UTF-8").trim();
            return t.startsWith("{") ? new JSONObject(t) : null;
        } finally {
            h.disconnect();
        }
    }

    /** Centimes vers « 1 234 € » (à partir de 1 000 €) ou « 45,10 € ». */
    static String euros(long centimes) {
        DecimalFormatSymbols s = new DecimalFormatSymbols(Locale.FRANCE);
        s.setGroupingSeparator('\u00a0');
        s.setDecimalSeparator(',');
        double v = Math.abs(centimes) / 100.0;
        return new DecimalFormat(v >= 1000 ? "#,##0" : "#,##0.00", s).format(v) + "\u00a0€";
    }

    private static void dessiner(Context c, AppWidgetManager m, int id) {
        int haut = m.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 110);
        m.updateAppWidget(id, vue(c, donnees(c), haut));
    }

    /** Contenu du widget (aussi dessiné par le test ApercuTest). */
    static RemoteViews vue(Context c, JSONObject d, int haut) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.valeur_widget);
        Intent i = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.vw_fond, PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        if (d == null) {
            v.setTextViewText(R.id.vw_valeur, "— €");
            v.setTextViewText(R.id.vw_delta, c.getString(R.string.widget_vide));
            v.setTextColor(R.id.vw_delta, GRIS);
            v.setViewVisibility(R.id.vw_courbe, View.GONE);
            v.setViewVisibility(R.id.vw_date, View.GONE);
        } else {
            boolean masque = d.optBoolean("masque");
            long d7 = d.optLong("d7");
            v.setTextViewText(R.id.vw_valeur, masque ? "•••• €" : euros(d.optLong("v")));
            v.setTextViewText(R.id.vw_delta, masque ? "Montants masqués" : d7 == 0 ? "Stable sur 7 jours" : (d7 > 0 ? "+" : "−") + euros(d7) + " sur 7 jours");
            v.setTextColor(R.id.vw_delta, masque || d7 == 0 ? GRIS : d7 > 0 ? VERT : ROUGE);
            Bitmap b = masque || haut < 100 ? null : courbe(d.optJSONArray("pts"), d7 < 0 ? ROUGE : VERT);
            v.setViewVisibility(R.id.vw_courbe, b == null ? View.GONE : View.VISIBLE);
            if (b != null) v.setImageViewBitmap(R.id.vw_courbe, b);
            String j = d.optString("jour");
            v.setViewVisibility(R.id.vw_date, j.length() == 10 && haut >= 100 ? View.VISIBLE : View.GONE);
            if (j.length() == 10) v.setTextViewText(R.id.vw_date, "Prix du " + j.substring(8) + "/" + j.substring(5, 7));
        }
        // Widget réduit à une case de haut : la valeur d'abord, sans titre ; puis sans la variation, pour ne rien couper.
        float k = c.getResources().getDisplayMetrics().density;
        int cote = Math.round(16 * k), marge = Math.round((haut < 100 ? 6 : 10) * k);
        v.setViewPadding(R.id.vw_fond, cote, marge, cote, marge);
        v.setViewVisibility(R.id.vw_titre, haut < 100 ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.vw_delta, haut < 70 ? View.GONE : View.VISIBLE);
        return v;
    }

    /** Courbe des 8 derniers jours, 600 × 140 points. */
    static Bitmap courbe(JSONArray pts, int couleur) {
        if (pts == null || pts.length() < 2) return null;
        double lo = Double.MAX_VALUE, hi = -Double.MAX_VALUE;
        for (int i = 0; i < pts.length(); i++) {
            lo = Math.min(lo, pts.optDouble(i, 0));
            hi = Math.max(hi, pts.optDouble(i, 0));
        }
        final int w = 600, h = 140, bord = 10;
        Path ligne = new Path();
        for (int i = 0; i < pts.length(); i++) {
            float x = bord + (w - 2f * bord) * i / (pts.length() - 1);
            float y = hi > lo ? (float) (h - bord - (h - 2 * bord) * (pts.optDouble(i, 0) - lo) / (hi - lo)) : h / 2f;
            if (i == 0) ligne.moveTo(x, y); else ligne.lineTo(x, y);
        }
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas k = new Canvas(b);
        Path fond = new Path(ligne);
        fond.lineTo(w - bord, h);
        fond.lineTo(bord, h);
        fond.close();
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setShader(new LinearGradient(0, 0, 0, h, (couleur & 0x00FFFFFF) | 0x40000000, Color.TRANSPARENT, Shader.TileMode.CLAMP));
        k.drawPath(fond, p);
        p.setShader(null);
        p.setColor(couleur);
        p.setStyle(Paint.Style.STROKE);
        p.setStrokeWidth(7);
        p.setStrokeJoin(Paint.Join.ROUND);
        p.setStrokeCap(Paint.Cap.ROUND);
        k.drawPath(ligne, p);
        return b;
    }
}
