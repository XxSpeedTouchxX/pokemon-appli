// Image d'aperçu du widget iPhone, dessinée par GitHub sur un Mac (.github/workflows/ios-check.yml).
// swiftc App/Widget/PartageWidget.swift App/Widget/CarteValeur.swift main.swift (ce fichier copié) puis ./apercu sortie.png
import AppKit
import SwiftUI

let x = DonneesWidget(v: 123400, d7: 3400, pts: [120000, 120600, 120300, 121500, 121200, 122600, 122400, 123400], masque: false, jour: "2027-01-10", url: "", cle: "", jeton: "")
var baisse = x; baisse.v = 4510; baisse.d7 = -800; baisse.pts = [5310, 5310, 5315, 4959, 4958, 4507, 4487, 4510]
var masque = x; masque.masque = true

struct Bloc: View {
    let x: DonneesWidget?, forme: CarteValeur.Forme, w: CGFloat, h: CGFloat
    var body: some View {
        CarteValeur(x: x, forme: forme).foregroundColor(.white).padding(forme == .verrou ? 6 : 16).frame(width: w, height: h)
            .background(forme == .verrou ? Color.gray : CarteValeur.fond).clipShape(RoundedRectangle(cornerRadius: 22))
    }
}
struct Planche: View {
    var body: some View {
        VStack(spacing: 16) {
            HStack(spacing: 16) { Bloc(x: x, forme: .petit, w: 158, h: 158); Bloc(x: x, forme: .moyen, w: 338, h: 158) }
            HStack(spacing: 16) { Bloc(x: baisse, forme: .petit, w: 158, h: 158); Bloc(x: masque, forme: .moyen, w: 338, h: 158) }
            HStack(spacing: 16) { Bloc(x: nil, forme: .petit, w: 158, h: 158); Bloc(x: x, forme: .verrou, w: 172, h: 76) }
        }.padding(20).background(Color(white: 0.85))
    }
}
@MainActor func dessiner() {
    let r = ImageRenderer(content: Planche())
    r.scale = 2
    guard let t = r.nsImage?.tiffRepresentation, let b = NSBitmapImageRep(data: t), let d = b.representation(using: .png, properties: [:]) else { fatalError("image impossible") }
    try! d.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
}
MainActor.assumeIsolated { dessiner() }
