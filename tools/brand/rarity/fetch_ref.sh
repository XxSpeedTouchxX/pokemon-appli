#!/usr/bin/env bash
# Modèles des symboles de rareté : bas d'une vraie carte par rareté (scans TCGdex et Scrydex, sources des visuels de l'app)
# et symboles de référence de Bulbapedia. Lancé par le workflow « Modèles des symboles de rareté » ; sert seulement à dessiner.
cd "$(dirname "$0")"; mkdir -p ref; UA="Mozilla/5.0 (compatible; rarity-ref/1.0)"
get() { [ -n "$SKIP" ] && return 1; curl -sfL -m 40 --retry 2 -A "$UA" -o "$2" "$1" && echo "ok $1" || echo "KO $1"; }
SKIP=${SKIP_NEW-1}
for c in me/me06/001 me/me06/005 me/me06/008 me/me06/011 me/me06/104 me/me06/118 me/me06/135 me/me06/141 me/30th/023 me/30th/157 me/30th/158 me/30th/130 me/30th/150 me/me02.5/265 sv/sv10.5w/172 sv/sv10/239 sv/sv08.5/116 sv/sv04.5/092 sv/sv04.5/200 sv/sv04.5/212 swsh/swsh12.5/013 swsh/swsh12.5/014 swsh/swsh12.5/016 swsh/swsh12.5/020 swsh/swsh12.5/054 swsh/swsh12.5/160 swsh/swsh4.5/17 hgss/hgss4/91 hgss/hgss4/99 pl/pl3/141 dp/dp3/1; do
  n=${c//\//_}; get "https://assets.tcgdex.net/fr/$c/high.png" /tmp/x.png && [ -s /tmp/x.png ] && convert /tmp/x.png -background '#808080' -flatten -gravity south -crop 100%x13%+0+0 +repage "ref/$n.png"; rm -f /tmp/x.png
done
for c in me55-R me55-G me55-B me55c-4 me55c-5 me55c-11 mep-1; do
  get "https://images.scrydex.com/pokemon/$c/large" /tmp/x.img && [ -s /tmp/x.img ] && convert /tmp/x.img -background '#808080' -flatten -quality 92 "ref/sdx_$c.jpg"; rm -f /tmp/x.img
done
SKIP=
# Anciennes séries et promos (langue comprise dans le chemin).
for c in fr/swsh/swsh7/166 fr/swsh/swsh7/204 fr/sm/sm12/1 fr/sm/sm12/237 fr/sm/sm2/18 fr/xy/xy8/12 fr/xy/xy2/107 fr/xy/xy1/1 fr/bw/bw5/103 fr/bw/bw1/115 en/bw/bw11/114 en/hgss/hgss1/ONE en/sm/sma/SV1 fr/swsh/swshp/SWSH001 en/sm/smp/SM01 fr/xy/xyp/XY01 fr/sv/svp/001 en/hgss/hgssp/HGSS01; do
  get "https://assets.tcgdex.net/$c/high.png" /tmp/x.png && [ -s /tmp/x.png ] && convert /tmp/x.png -background '#808080' -flatten -gravity south -crop 100%x13%+0+0 +repage "ref/old_${c//\//_}.png"; rm -f /tmp/x.png
done
for c in swsh45sv/SV001 swsh45sv/SV105 swsh12tg/TG23 cel25c/2_A; do
  get "https://images.pokemontcg.io/${c}_hires.png" /tmp/x.png && [ -s /tmp/x.png ] && convert /tmp/x.png -resize 600x -background '#808080' -flatten "ref/old_${c//\//_}.png"; rm -f /tmp/x.png
done
ls -la ref
