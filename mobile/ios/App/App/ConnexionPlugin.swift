import Foundation
import Capacitor
import AuthenticationServices

// Connexion avec Apple ou Google (2027-01-02, porteur, point E5). Google refuse sa page de connexion dans une app qui
// affiche un site : elle s'ouvre ici dans la fenêtre de connexion sécurisée d'iOS, puis revient par dropicards://.
// Appelée par tools/web/oauth.js : Capacitor.Plugins.Connexion.ouvrir({ url }) rend { url } (l'adresse de retour).
// Seule la page de connexion du serveur de Dropicards peut être ouverte.
@objc(ConnexionPlugin)
public class ConnexionPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "ConnexionPlugin"
    public let jsName = "Connexion"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "ouvrir", returnType: CAPPluginReturnPromise)
    ]
    private var session: ASWebAuthenticationSession?

    @objc func ouvrir(_ call: CAPPluginCall) {
        guard let text = call.getString("url"), let url = URL(string: text),
              url.scheme == "https", url.host == "api.dropicards.fr", url.path == "/auth/v1/authorize" else {
            call.reject("Adresse refusée", "refused")
            return
        }
        DispatchQueue.main.async {
            self.session?.cancel()
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: "dropicards") { back, _ in
                self.session = nil
                if let back = back {
                    call.resolve(["url": back.absoluteString])
                } else {
                    call.reject("Connexion annulée", "cancelled")
                }
            }
            session.presentationContextProvider = self
            self.session = session
            if !session.start() {
                self.session = nil
                call.reject("Connexion indisponible", "unavailable")
            }
        }
    }

    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        return self.bridge?.viewController?.view.window ?? ASPresentationAnchor()
    }
}
