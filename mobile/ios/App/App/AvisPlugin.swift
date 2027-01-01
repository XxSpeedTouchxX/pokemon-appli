import Foundation
import Capacitor
import StoreKit

// Fenêtre à étoiles d'Apple (2027-01-01, porteur : noter l'app sans la quitter). Appelée par tools/web/review.js après un
// bon moment : Capacitor.Plugins.Avis.demander(). iOS décide seul s'il l'affiche (3 fois par an au plus par personne) et
// ne dit jamais si un avis a été laissé. Dans TestFlight, elle ne s'affiche pas.
@objc(AvisPlugin)
public class AvisPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AvisPlugin"
    public let jsName = "Avis"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "demander", returnType: CAPPluginReturnPromise)
    ]

    @objc func demander(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else {
                call.reject("Écran indisponible", "unavailable")
                return
            }
            if #available(iOS 16.0, *) {
                AppStore.requestReview(in: scene)
            } else {
                SKStoreReviewController.requestReview(in: scene)
            }
            call.resolve()
        }
    }
}
