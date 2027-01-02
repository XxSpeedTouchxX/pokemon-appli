package fr.dropicards.app;

import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;

import androidx.core.content.FileProvider;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;

/**
 * Partage un fichier créé par l'app (2027-01-02, inventaire PDF pour l'assurance, tools/web/assure.js) : la page web de
 * l'app Android ne peut ni télécharger ni partager un fichier toute seule.
 * Capacitor.nativePromise('Fichiers', 'partager', { nom, type, donnees (base64) }) ouvre la feuille de partage d'Android
 * (Drive, e-mail, impression…). Le fichier reste dans le cache privé de l'app, et remplace le précédent.
 */
@CapacitorPlugin(name = "Fichiers")
public class FichiersPlugin extends Plugin {

    @PluginMethod
    public void partager(PluginCall call) {
        String nom = call.getString("nom", ""), type = call.getString("type", ""), donnees = call.getString("donnees", "");
        // Nom simple et PDF seulement : jamais un chemin.
        if (nom == null || !nom.matches("[A-Za-z0-9._-]{1,80}\\.pdf") || !"application/pdf".equals(type) || donnees == null || donnees.isEmpty()) {
            call.reject("Fichier refusé");
            return;
        }
        try {
            File dossier = new File(getContext().getCacheDir(), "partage");
            if (!dossier.exists() && !dossier.mkdirs()) { call.reject("Dossier indisponible"); return; }
            File[] anciens = dossier.listFiles();
            if (anciens != null) for (File f : anciens) f.delete();
            File fichier = new File(dossier, nom);
            try (FileOutputStream out = new FileOutputStream(fichier)) { out.write(Base64.decode(donnees, Base64.DEFAULT)); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", fichier);
            Intent envoi = new Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri);
            envoi.setClipData(ClipData.newRawUri(nom, uri));
            envoi.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent choix = Intent.createChooser(envoi, "Enregistrer ou partager");
            choix.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            getActivity().startActivity(choix);
            call.resolve();
        } catch (Exception e) {
            call.reject("Partage impossible", e);
        }
    }
}
