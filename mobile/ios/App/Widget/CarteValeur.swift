import SwiftUI

// Dessin du widget « Ma collection » : valeur, variation sur 7 jours, courbe des 8 derniers jours. Sans WidgetKit, pour être
// dessiné aussi en image par GitHub (mobile/ios/apercu-widget.swift).
struct CarteValeur: View {
    enum Forme { case petit, moyen, verrou }
    let x: DonneesWidget?
    let forme: Forme

    static let fond = Color(red: 11 / 255, green: 17 / 255, blue: 32 / 255)
    private let jaune = Color(red: 1, green: 214 / 255, blue: 10 / 255)
    private let vert = Color(red: 61 / 255, green: 220 / 255, blue: 132 / 255)
    private let rouge = Color(red: 1, green: 155 / 255, blue: 155 / 255)
    private let gris = Color(red: 201 / 255, green: 211 / 255, blue: 234 / 255)

    // « 1 234 € » à partir de 1 000 €, « 45,10 € » en dessous.
    static func euros(_ centimes: Int) -> String {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.locale = Locale(identifier: "fr_FR")
        f.groupingSeparator = "\u{00a0}"
        let v = Double(abs(centimes)) / 100, n = v >= 1000 ? 0 : 2
        f.minimumFractionDigits = n
        f.maximumFractionDigits = n
        return (f.string(from: NSNumber(value: v)) ?? "0") + "\u{00a0}€"
    }

    private var valeur: String {
        guard let x = x else { return "— €" }
        return x.masque ? "•••• €" : CarteValeur.euros(x.v)
    }
    private var delta: String {
        guard let x = x else { return "Ouvre Dropicards pour afficher ta collection" }
        if x.masque { return "Montants masqués" }
        if x.d7 == 0 { return "Stable sur 7 jours" }
        return (x.d7 > 0 ? "+" : "−") + CarteValeur.euros(x.d7) + (forme == .moyen ? " sur 7 jours" : " en 7 j")
    }
    private var couleur: Color {
        guard let x = x, !x.masque, x.d7 != 0 else { return gris }
        return x.d7 > 0 ? vert : rouge
    }
    private var date: String {
        guard let j = x?.jour, j.count == 10 else { return "" }
        return "Prix du " + j.suffix(2) + "/" + j.dropFirst(5).prefix(2)
    }

    var body: some View {
        if forme == .verrou {
            VStack(alignment: .leading, spacing: 1) {
                Text("Ma collection").font(.system(size: 12, weight: .semibold))
                Text(valeur).font(.system(size: 20, weight: .bold)).minimumScaleFactor(0.6)
                Text(delta).font(.system(size: 12)).minimumScaleFactor(0.7)
            }
            .lineLimit(1)
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            VStack(alignment: .leading, spacing: 3) {
                HStack {
                    Text("Ma collection").font(.system(size: 13, weight: .bold)).foregroundColor(jaune)
                    Spacer(minLength: 4)
                    if forme == .moyen { Text(date).font(.system(size: 11)).foregroundColor(gris.opacity(0.8)) }
                }
                Text(valeur).font(.system(size: forme == .moyen ? 32 : 26, weight: .bold)).foregroundColor(.white).lineLimit(1).minimumScaleFactor(0.5)
                Text(delta).font(.system(size: 13, weight: .medium)).foregroundColor(couleur).lineLimit(x == nil ? 3 : 1).minimumScaleFactor(0.8)
                if let x = x, !x.masque, x.pts.count > 1 {
                    Courbe(pts: x.pts).stroke(couleur, style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
                        .padding(.top, 6).padding(.horizontal, 1).accessibilityHidden(true)
                } else {
                    Spacer(minLength: 0)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

struct Courbe: Shape {
    let pts: [Int]
    func path(in r: CGRect) -> Path {
        let lo = pts.min() ?? 0, hi = pts.max() ?? 0
        return Path { p in
            for (i, v) in pts.enumerated() {
                let x = r.minX + r.width * CGFloat(i) / CGFloat(max(1, pts.count - 1))
                let y = hi > lo ? r.maxY - r.height * CGFloat(v - lo) / CGFloat(hi - lo) : r.midY
                if i == 0 { p.move(to: CGPoint(x: x, y: y)) } else { p.addLine(to: CGPoint(x: x, y: y)) }
            }
        }
    }
}
