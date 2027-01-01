package fr.dropicards.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * Fenêtre à étoiles de Google Play (2027-01-01, porteur : noter l'app sans la quitter). Appelée par tools/web/review.js
 * après un bon moment : Capacitor.Plugins.Avis.demander(). Google décide seul s'il l'affiche et ne dit jamais si un avis a
 * été laissé. Elle ne s'affiche que dans une app installée depuis Google Play.
 */
@CapacitorPlugin(name = "Avis")
public class AvisPlugin extends Plugin {

    @PluginMethod
    public void demander(PluginCall call) {
        ReviewManager manager = ReviewManagerFactory.create(getContext());
        manager.requestReviewFlow().addOnCompleteListener(task -> {
            if (!task.isSuccessful() || getActivity() == null) {
                call.reject("Fenêtre d'avis indisponible");
                return;
            }
            manager.launchReviewFlow(getActivity(), task.getResult()).addOnCompleteListener(done -> call.resolve());
        });
    }
}
