import UIKit
import Capacitor

// Écran principal de l'app : celui de Capacitor, avec les modules natifs propres à Dropicards (2026-12-17).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AdAttributionPlugin())
        bridge?.registerPluginInstance(AvisPlugin())
        bridge?.registerPluginInstance(ConnexionPlugin())
        bridge?.registerPluginInstance(WidgetPlugin())
    }
}
