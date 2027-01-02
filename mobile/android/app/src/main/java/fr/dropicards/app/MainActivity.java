package fr.dropicards.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Module « Reglages » (ReglagesPlugin) : enregistré avant le démarrage de Capacitor.
        registerPlugin(ReglagesPlugin.class);
        // Module « Avis » (AvisPlugin) : fenêtre à étoiles de Google Play.
        registerPlugin(AvisPlugin.class);
        // Module « Fichiers » (FichiersPlugin) : partage de l'inventaire PDF.
        registerPlugin(FichiersPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
