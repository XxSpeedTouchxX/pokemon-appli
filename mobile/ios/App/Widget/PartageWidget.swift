import Foundation
import Security

// Données du widget « Ma collection » (2027-01-02, porteur : point I4), communes à l'app et au widget. L'app les écrit
// (WidgetPlugin.swift), le widget les lit et les rafraîchit. Gardées dans le trousseau partagé de l'équipe
// (fr.dropicards.partage, App.entitlements et Widget.entitlements) : rien à créer à la main chez Apple.
struct DonneesWidget: Codable, Equatable {
    var v: Int          // centimes
    var d7: Int
    var pts: [Int]
    var masque: Bool
    var jour: String    // AAAA-MM-JJ
    var url: String
    var cle: String
    var jeton: String
}

enum PartageWidget {
    private static let compte = "widget-valeur"

    private static var base: [String: Any] {
        var q: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "fr.dropicards.widget",
            kSecAttrAccount as String: compte
        ]
        // « GroupeTrousseau » (Info.plist) : préfixe de l'équipe + fr.dropicards.partage. Simulateur sans signature : vide.
        if let g = Bundle.main.object(forInfoDictionaryKey: "GroupeTrousseau") as? String, g.hasSuffix(".fr.dropicards.partage") {
            q[kSecAttrAccessGroup as String] = g
        }
        return q
    }

    static func lire() -> DonneesWidget? {
        var q = base
        q[kSecReturnData as String] = true
        var r: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &r) == errSecSuccess, let d = r as? Data else { return nil }
        return try? JSONDecoder().decode(DonneesWidget.self, from: d)
    }

    @discardableResult
    static func ecrire(_ x: DonneesWidget) -> Bool {
        guard let d = try? JSONEncoder().encode(x) else { return false }
        let maj: [String: Any] = [kSecValueData as String: d]
        let s = SecItemUpdate(base as CFDictionary, maj as CFDictionary)
        if s == errSecSuccess { return true }
        guard s == errSecItemNotFound else { return false }
        var q = base
        q[kSecValueData as String] = d
        // Lisible téléphone verrouillé (après le premier déverrouillage), jamais copié vers un autre appareil.
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        return SecItemAdd(q as CFDictionary, nil) == errSecSuccess
    }

    static func effacer() { SecItemDelete(base as CFDictionary) }
}
