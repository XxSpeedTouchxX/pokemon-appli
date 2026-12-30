#!/usr/bin/env python3
# Logos proposés pour « La vitrine de nos partenaires » (2026-12-30, porteur : « la poignée de main plus visible »).
# Tracé des mains : icône « handshake » de Lucide (licence ISC, https://lucide.dev), remplie et colorée par Dropicards.
# Écrit coin-partenaires-1 à 5.svg ici et web/img/brand/coin-partenaires.svg (celui qui est affiché : argument, 5 par défaut, choix du porteur).
import os, sys, shutil
D = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../web/img/brand/')
H = os.path.dirname(os.path.abspath(__file__)) + '/'
N = '#0B1120'
def hands(left='#F0AE84', right='#FFE3C7', l2='#FFD60A', r2='#2DD4BF', w=1.5, sleeves=True):
    s = ('<path d="M3 3.500H11L7.500 7.500a2.100 2.100 0 0 0 3 3l.9-.9a3 3 0 0 1 4.200 0L19.500 13.500a2.100 2.100 0 0 1-3 3 2.100 2.100 0 0 1-3.500 2.500l-1.200-.6a2.100 2.100 0 0 1-3.300 2.100L2 14z" fill="%s"/>' % left
      + '<path d="M21 3.500l1.500 10.500H20L15.620 9.620a3 3 0 0 0-4.240 0l-.88.88a2.100 2.100 0 0 1-3-3l2.810-2.810a5.790 5.790 0 0 1 7.060-.87l.47.28a2 2 0 0 0 1.420.25z" fill="%s"/>' % right
      + '<g fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"><path d="M11 17l2 2a1 1 0 1 0 3-3"/><path d="M14 14l2.500 2.500a1 1 0 1 0 3-3l-3.880-3.880a3 3 0 0 0-4.240 0l-.88.88a1 1 0 1 1-3-3l2.810-2.810a5.790 5.790 0 0 1 7.060-.87l.47.28a2 2 0 0 0 1.420.25L21 4"/><path d="M22 14h-2"/><path d="M2 14l6.500 6.500a1 1 0 1 0 3-3"/><path d="M3 4h8"/></g>' % (N, w))
    if sleeves:
        s += ('<path d="M-3.600 1.900H2.600a1 1 0 0 1 1 1.100L2.700 15a1 1 0 0 1-1 .9h-5.300z" fill="%s" stroke="%s" stroke-width="1.300" stroke-linejoin="round"/>' % (l2, N)
          + '<path d="M27.600 1.900h-6.200a1 1 0 0 0-1 1.100l.9 12a1 1 0 0 0 1 .9h5.300z" fill="%s" stroke="%s" stroke-width="1.300" stroke-linejoin="round"/>' % (r2, N))
    return s
def awning(x, y, w, h):
    n = 6; c = w / n; o = ''
    for i in range(n):
        o += '<path d="M%.2f %.2fh%.2fv%.2fa%.2f %.2f 0 0 1-%.2f 0z" fill="%s" stroke="%s" stroke-width="1.200" stroke-linejoin="round"/>' % (x+i*c, y, c, h, c/2, c/2, c, '#FFD60A' if i % 2 == 0 else '#F6F8FC', N)
    return o
# Toit du petit magasin de l'ancien logo (vitrine.svg), élargi aux deux manches.
ROOF = ('<g transform="translate(-5.400 -9.600) scale(1.450 1.120)" stroke="%s" stroke-width="1.150" stroke-linejoin="round"><path d="M3.400 2.400h17.200l2.200 6.200H1.200z" fill="#F6F8FC" stroke="none"/><path d="M3.400 2.400h3.440l-.69 6.200H1.200zM10.280 2.400h3.440l.43 6.200H9.850zM17.160 2.400h3.440l2.200 6.200h-4.950z" fill="#FFD60A" stroke="none"/><path d="M3.400 2.400h17.200l2.200 6.200H1.200z" fill="none"/><path d="M1.200 8.600a2.200 2.200 0 0 0 4.300 0a2.200 2.200 0 0 0 4.300 0a2.200 2.200 0 0 0 4.400 0a2.200 2.200 0 0 0 4.300 0a2.200 2.200 0 0 0 4.300 0" fill="#FFD60A"/></g>' % N)
HEART = '<path d="M12-.6c-1.500-1.300-4-3-4-5.300 0-2.500 3-3.100 4-1 1-2.100 4-1.500 4 1 0 2.300-2.500 4-4 5.300z" fill="#FF5C7A" stroke="%s" stroke-width="1.200" stroke-linejoin="round"/>' % N
V = {
 1: ('-4.800 0.800 33.600 21.900', hands()),
 2: ('-4.800 -8.600 33.600 31.300', awning(-3, -7.9, 30, 5.2) + hands()),
 3: ('-5.500 -5.500 35 35', '<circle cx="12" cy="12" r="16.700" fill="#24345C" stroke="#FFD60A" stroke-width="1.600"/><g transform="translate(2.900 2.700) scale(.76)">' + hands() + '</g>'),
 4: ('-4.800 -9.500 33.600 32.200', HEART + hands('#FFD60A', '#2DD4BF', '#F6F8FC', '#F6F8FC')),
 5: ('-5.200 -7.900 34.400 30.700', hands() + ROOF), # choix du porteur (2026-12-30) : toit de l'ancien logo, nouvelle poignée de main
}
for k, (vb, body) in V.items():
    x, y, w, h = map(float, vb.split())
    open(H + 'coin-partenaires-%d.svg' % k, 'w').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s" width="%g" height="%g">\n  <!-- tools/brand/partenaires/make.py ; mains : Lucide (ISC) -->\n  %s\n</svg>\n' % (vb, w, h, body))
shutil.copy(H + 'coin-partenaires-%s.svg' % (sys.argv[1] if len(sys.argv) > 1 else '5'), D + 'coin-partenaires.svg')
