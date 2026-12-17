import Foundation
import Capacitor
import AdServices

// Jeton d'attribution Apple Ads (2026-12-17, porteur : savoir quelles installations viennent des pubs Apple Ads).
// AAAttribution.attributionToken() (framework AdServices, iOS 14.3+) donne un jeton valable 24 h, sans identifiant
// publicitaire ni demande de suivi (ATT). L'app web le lit par Capacitor.Plugins.AdAttribution.token() et l'envoie au
// serveur (fonction « attribution »), qui le donne à Apple. Rien n'est envoyé d'ici.
@objc(AdAttributionPlugin)
public class AdAttributionPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AdAttributionPlugin"
    public let jsName = "AdAttribution"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "token", returnType: CAPPluginReturnPromise)
    ]

    @objc func token(_ call: CAPPluginCall) {
        if #available(iOS 14.3, *) {
            do {
                let token = try AAAttribution.attributionToken()
                call.resolve(["token": token])
            } catch {
                call.reject("Jeton d'attribution indisponible", "unavailable", error)
            }
        } else {
            call.reject("iOS trop ancien pour l'attribution", "unsupported")
        }
    }
}
