import Foundation
import Capacitor
import WidgetKit

// Widget « Ma collection » (2027-01-02, porteur : point I4). Appelé par tools/web/recap.js : afficher({ v, d7, pts, masque,
// jour, url, cle, jeton }), montants en centimes ; effacer() à la déconnexion. infos().push : cette version de l'app sait
// recevoir les notifications (sur Android, dépend de Firebase).
@objc(WidgetPlugin)
public class WidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "WidgetPlugin"
    public let jsName = "Widget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "infos", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "afficher", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "effacer", returnType: CAPPluginReturnPromise)
    ]

    @objc func infos(_ call: CAPPluginCall) { call.resolve(["push": true]) }

    @objc func afficher(_ call: CAPPluginCall) {
        let pts = (call.getArray("pts") ?? []).compactMap { ($0 as? NSNumber)?.intValue }
        let x = DonneesWidget(v: call.getInt("v") ?? 0, d7: call.getInt("d7") ?? 0, pts: pts, masque: call.getBool("masque") ?? false,
                              jour: call.getString("jour") ?? "", url: call.getString("url") ?? "", cle: call.getString("cle") ?? "", jeton: call.getString("jeton") ?? "")
        if PartageWidget.lire() != x {
            guard PartageWidget.ecrire(x) else { call.reject("Trousseau indisponible"); return }
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve()
    }

    @objc func effacer(_ call: CAPPluginCall) {
        PartageWidget.effacer()
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
