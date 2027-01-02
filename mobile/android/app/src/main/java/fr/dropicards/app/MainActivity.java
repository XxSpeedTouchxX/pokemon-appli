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
        // Module « Connexion » (ConnexionPlugin) : connexion avec Apple ou Google.
        registerPlugin(ConnexionPlugin.class);
        // Module « Widget » (WidgetPlugin) : valeur de la collection sur l'écran d'accueil.
        registerPlugin(WidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
