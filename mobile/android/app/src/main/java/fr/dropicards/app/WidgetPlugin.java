package fr.dropicards.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Widget « Ma collection » (2027-01-02, porteur : point I4). Appelé par tools/web/recap.js : afficher({ v, d7, pts, masque,
 * jour, url, cle, jeton }), montants en centimes ; effacer() à la déconnexion. infos().push dit si l'app a été fabriquée avec
 * Firebase (google-services.json) : sans lui, le module de notifications fermerait l'app, notif.js ne l'appelle donc pas.
 */
@CapacitorPlugin(name = "Widget")
public class WidgetPlugin extends Plugin {

    @PluginMethod
    public void infos(PluginCall call) {
        Context c = getContext();
        int[] ids = AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, ValeurWidget.class));
        JSObject r = new JSObject();
        r.put("push", c.getResources().getIdentifier("google_app_id", "string", c.getPackageName()) != 0);
        r.put("poses", ids == null ? 0 : ids.length);
        call.resolve(r);
    }

    @PluginMethod
    public void afficher(PluginCall call) {
        ValeurWidget.prefs(getContext()).edit().putString("donnees", call.getData().toString()).putLong("lu", System.currentTimeMillis()).apply();
        ValeurWidget.dessinerTous(getContext());
        call.resolve();
    }

    @PluginMethod
    public void effacer(PluginCall call) {
        ValeurWidget.prefs(getContext()).edit().clear().apply();
        ValeurWidget.dessinerTous(getContext());
        call.resolve();
    }
}
