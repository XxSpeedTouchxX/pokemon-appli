package fr.dropicards.app;

import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Ouvre la page « Infos sur l'appli » de Dropicards dans les réglages d'Android (2026-11-30, porteur : après un
 * « Ne pas autoriser » de la caméra, aller dans les réglages du téléphone était trop long).
 * Appelé par la pré-gradation (tools/web/pregrade.js) : Capacitor.nativePromise('Reglages', 'ouvrirApp', {}).
 * L'utilisateur y touche « Autorisations › Appareil photo › Autoriser » ; la caméra repart quand il revient.
 */
@CapacitorPlugin(name = "Reglages")
public class ReglagesPlugin extends Plugin {

    @PluginMethod
    public void ouvrirApp(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("Réglages de l'app indisponibles", e);
        }
    }
}
