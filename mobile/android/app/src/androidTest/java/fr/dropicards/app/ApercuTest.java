package fr.dropicards.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.TextView;

import androidx.lifecycle.Lifecycle;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileOutputStream;

/** Sur un vrai Android (émulateur, .github/workflows/android-check.yml) : l'app s'ouvre sans planter, le widget se dessine. */
@RunWith(AndroidJUnit4.class)
public class ApercuTest {

    @Test
    public void appOuverteSansPlanter() throws Exception {
        try (ActivityScenario<MainActivity> s = ActivityScenario.launch(MainActivity.class)) {
            Thread.sleep(8000);
            assertTrue(s.getState().isAtLeast(Lifecycle.State.STARTED));
            s.onActivity(a -> {
                assertNotNull(a.getBridge().getPlugin("Widget"));
                assertNotNull(a.getBridge().getPlugin("PushNotifications"));
            });
        }
    }

    @Test
    public void widgetDessine() throws Exception {
        assertEquals("1\u00a0234\u00a0€", ValeurWidget.euros(123400));
        assertEquals("45,10\u00a0€", ValeurWidget.euros(4510));
        String base = "{\"v\":123400,\"d7\":3400,\"pts\":[120000,120600,120300,121500,121200,122600,122400,123400],\"masque\":false,\"jour\":\"2027-01-10\"}";
        dessiner("hausse", new JSONObject(base), 250, 130);
        dessiner("baisse", new JSONObject(base.replace("123400,\"d7\":3400", "4510,\"d7\":-800")), 180, 130);
        dessiner("masque", new JSONObject(base.replace("false", "true")), 250, 130);
        dessiner("bas", new JSONObject(base), 250, 76);
        dessiner("mini", new JSONObject(base), 180, 50);
        dessiner("vide", null, 180, 130);
    }

    private void dessiner(String nom, JSONObject d, int l, int h) throws Exception {
        final Context c = InstrumentationRegistry.getInstrumentation().getTargetContext();
        final float k = c.getResources().getDisplayMetrics().density;
        final Bitmap[] b = new Bitmap[1];
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() -> {
            FrameLayout f = new FrameLayout(c);
            View v = ValeurWidget.vue(c, d, h).apply(c, f);
            f.addView(v, new FrameLayout.LayoutParams(-1, -1));
            int w = Math.round(l * k), t = Math.round(h * k);
            f.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(t, View.MeasureSpec.EXACTLY));
            f.layout(0, 0, w, t);
            // Rien de coupé : texte entier, tout dans le cadre, courbe assez haute pour être lue.
            for (int id : new int[] { R.id.vw_valeur, R.id.vw_delta }) {
                TextView x = v.findViewById(id);
                if (x.getVisibility() == View.GONE) { assertEquals(nom + " : variation", "mini", nom); continue; }
                int bas = x.getBottom() + ((View) x.getParent()).getTop();
                assertTrue(nom + " : texte dépasse (" + bas + " sur " + t + ")", bas <= t && x.getLayout().getHeight() <= x.getHeight());
                for (int i = 0; i < x.getLineCount(); i++) assertEquals(nom + " : texte coupé", 0, x.getLayout().getEllipsisCount(i));
            }
            View courbe = v.findViewById(R.id.vw_courbe);
            assertEquals(nom + " : courbe", d != null && !d.optBoolean("masque") && h >= 100, courbe.getVisibility() == View.VISIBLE);
            if (courbe.getVisibility() == View.VISIBLE) assertTrue(nom + " : courbe trop basse", courbe.getHeight() >= 20 * k);
            b[0] = Bitmap.createBitmap(w, t, Bitmap.Config.ARGB_8888);
            f.draw(new Canvas(b[0]));
        });
        File out = new File(c.getFilesDir(), "widget-" + nom + ".png");
        try (FileOutputStream o = new FileOutputStream(out)) { b[0].compress(Bitmap.CompressFormat.PNG, 100, o); }
    }
}
