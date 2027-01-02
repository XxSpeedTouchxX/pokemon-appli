import SwiftUI
import WidgetKit

// Widget de l'écran d'accueil et de l'écran verrouillé (2027-01-02, porteur : point I4). iOS le réveille environ toutes les
// 6 heures : il relit la valeur sur le serveur avec son jeton (widget_value, tools/supabase/085_recap_dimanche.sql), qui
// n'ouvre rien d'autre du compte. Sans réseau ou sans compte : dernière valeur donnée par l'app.
struct Entree: TimelineEntry {
    let date: Date
    let x: DonneesWidget?
}

struct Fournisseur: TimelineProvider {
    private let exemple = DonneesWidget(v: 123400, d7: 3400, pts: [120000, 120600, 120300, 121500, 121200, 122600, 122400, 123400], masque: false, jour: "", url: "", cle: "", jeton: "")

    func placeholder(in context: Context) -> Entree { Entree(date: Date(), x: exemple) }
    func getSnapshot(in context: Context, completion: @escaping (Entree) -> Void) {
        completion(Entree(date: Date(), x: PartageWidget.lire() ?? (context.isPreview ? exemple : nil)))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entree>) -> Void) {
        let x = PartageWidget.lire()
        relire(x) { y in
            completion(Timeline(entries: [Entree(date: Date(), x: y)], policy: .after(Date().addingTimeInterval(6 * 3600))))
        }
    }

    private struct Reponse: Decodable { let v: Int; let d7: Int?; let pts: [Int]?; let jour: String?; let masque: Bool? }

    private func relire(_ x: DonneesWidget?, fin: @escaping (DonneesWidget?) -> Void) {
        guard let x = x, !x.jeton.isEmpty, x.url.hasPrefix("https://"), let u = URL(string: x.url + "/rest/v1/rpc/widget_value") else { fin(x); return }
        var r = URLRequest(url: u, timeoutInterval: 8)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue(x.cle, forHTTPHeaderField: "apikey")
        r.setValue("Bearer " + x.cle, forHTTPHeaderField: "Authorization")
        r.httpBody = try? JSONSerialization.data(withJSONObject: ["p_token": x.jeton])
        URLSession.shared.dataTask(with: r) { d, h, _ in
            guard (h as? HTTPURLResponse)?.statusCode == 200, let d = d, let n = try? JSONDecoder().decode(Reponse.self, from: d) else { fin(x); return }
            // Déconnexion ou changement de compte pendant la lecture : la réponse n'est plus la bonne.
            let now = PartageWidget.lire()
            guard var y = now, y.jeton == x.jeton else { fin(now); return }
            y.v = n.v
            y.d7 = n.d7 ?? 0
            y.pts = n.pts ?? []
            y.jour = n.jour ?? y.jour
            y.masque = n.masque ?? y.masque
            PartageWidget.ecrire(y)
            fin(y)
        }.resume()
    }
}

struct VueValeur: View {
    @Environment(\.widgetFamily) private var famille
    let e: Entree

    private var forme: CarteValeur.Forme {
        if #available(iOS 16.0, *), famille == .accessoryRectangular { return .verrou }
        return famille == .systemMedium ? .moyen : .petit
    }
    var body: some View {
        let carte = CarteValeur(x: e.x, forme: forme)
        if #available(iOS 17.0, *) {
            carte.containerBackground(for: .widget) { if forme == .verrou { Color.clear } else { CarteValeur.fond } }
        } else if forme == .verrou {
            carte
        } else {
            carte.padding(16).background(CarteValeur.fond)
        }
    }
}

@main
struct ValeurWidget: Widget {
    private var familles: [WidgetFamily] {
        if #available(iOS 16.0, *) { return [.systemSmall, .systemMedium, .accessoryRectangular] }
        return [.systemSmall, .systemMedium]
    }
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "fr.dropicards.valeur", provider: Fournisseur()) { VueValeur(e: $0) }
            .configurationDisplayName("Ma collection")
            .description("La valeur de ta collection et sa variation sur 7 jours.")
            .supportedFamilies(familles)
    }
}
