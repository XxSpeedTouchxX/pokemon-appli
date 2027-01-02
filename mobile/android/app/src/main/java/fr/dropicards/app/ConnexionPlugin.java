package fr.dropicards.app;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

import androidx.browser.customtabs.CustomTabsIntent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Connexion avec Apple ou Google (2027-01-02, porteur, point E5). Google refuse sa page de connexion dans une app qui
 * affiche un site : elle s'ouvre ici dans un onglet du navigateur du téléphone, puis revient par dropicards://.
 * Appelée par tools/web/oauth.js : Capacitor.Plugins.Connexion.ouvrir({ url }) rend { url } (l'adresse de retour).
 * Seule la page de connexion du serveur de Dropicards peut être ouverte.
 */
@CapacitorPlugin(name = "Connexion")
public class ConnexionPlugin extends Plugin {

    private PluginCall waiting;
    private boolean left;

    @PluginMethod
    public void ouvrir(PluginCall call) {
        String text = call.getString("url", "");
        Uri url = Uri.parse(text);
        if (!"https".equals(url.getScheme()) || !"api.dropicards.fr".equals(url.getHost()) || !"/auth/v1/authorize".equals(url.getPath())) {
            call.reject("Adresse refusée", "refused");
            return;
        }
        getActivity().runOnUiThread(() -> {
            if (waiting != null) waiting.reject("Connexion annulée", "cancelled");
            waiting = call;
            left = false;
            try {
                new CustomTabsIntent.Builder().build().launchUrl(getActivity(), url);
            } catch (ActivityNotFoundException e) {
                waiting = null;
                call.reject("Aucun navigateur sur ce téléphone", "unavailable");
            }
        });
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        if (waiting != null) left = true;
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        Uri back = intent == null ? null : intent.getData();
        if (waiting == null || back == null || !"dropicards".equals(back.getScheme()) || !"connexion".equals(back.getHost())) return;
        PluginCall call = waiting;
        waiting = null;
        call.resolve(new JSObject().put("url", back.toString()));
    }

    // Onglet fermé sans se connecter : la demande s'arrête, l'app reprend la main.
    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (waiting == null || !left) return;
        PluginCall call = waiting;
        new Handler(Looper.getMainLooper()).postDelayed(() -> {
            if (waiting != call) return;
            waiting = null;
            call.reject("Connexion annulée", "cancelled");
        }, 1200);
    }
}
