"""Logo officiel de TCGplayer pour la ligne « TCGplayer » du prix du marché (2027-01-01, porteur : « je veux le logo de TCGplayer »).

Cherche dans l'ordre : fichier du logo sur le site de TCGplayer, icône du site, Wikimedia Commons. Une seule demande par adresse ;
un refus (403) n'est pas contourné. Écrit chaque image trouvée dans tools/market/tcgplayer/ ; le choix et la mise au format se
font ensuite à la main. Marque déposée de TCGplayer (point H3, docs/14), affichée seulement à côté d'un lien vers son site."""
import json
import re
from pathlib import Path
from urllib.parse import quote, urljoin
from urllib.request import Request, urlopen

OUT = Path(__file__).with_name("tcgplayer")
UA = {"User-Agent": "Mozilla/5.0 (compatible; Dropicards/1.0; +https://dropicards.fr)"}


def get(url):
    try:
        with urlopen(Request(url, headers=UA), timeout=40) as r:
            b, t = r.read(), r.headers.get("Content-Type", "")
            print("OK", url, t, len(b))
            return b, t
    except Exception as e:  # noqa: BLE001
        print("NON", url, e)
        return None, ""


def main():
    urls = ["https://mp-assets.tcgplayer.com/img/TCGplayer-logo-primary@2x.png", "https://www.tcgplayer.com/favicon.ico", "https://www.tcgplayer.com/apple-touch-icon.png"]
    for page in ("https://www.tcgplayer.com/", "https://seller.tcgplayer.com/", "https://infinite.tcgplayer.com/"):
        b, _ = get(page)
        html = (b or b"").decode("utf-8", "replace")
        for m in re.findall(r'(?:href|src|content)=["\']([^"\']+\.(?:svg|png|ico|webp)[^"\']*)["\']', html):
            if re.search(r"logo|icon|brand", m, re.I):
                urls.append(urljoin(page, m.replace("&amp;", "&")))
    b, _ = get("https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url&gsrsearch=" + quote("TCGplayer"))
    for p in (((json.loads(b) if b else {}).get("query") or {}).get("pages") or {}).values():
        print("COMMONS", p.get("title"))
        urls.append(p["imageinfo"][0]["url"])
    OUT.mkdir(exist_ok=True)
    for i, u in enumerate(dict.fromkeys(urls[:30])):
        b, t = get(u)
        if b and "html" not in t and len(b) < 600000:
            ext = re.search(r"\.(svg|png|ico|webp|jpe?g)", u, re.I)
            (OUT / f"{i:02d}.{ext.group(1).lower() if ext else 'bin'}").write_bytes(b)


if __name__ == "__main__":
    main()
