# Icône « La vitrine de nos partenaires » en 3D pour /decouvrir/ (2026-12-30, porteur), sans crédit d'image :
# chaque couleur du logo plat est gonflée (distance au bord -> hauteur -> normale), puis éclairée comme les autres icônes 3D.
#   python3 relief.py plat.png sortie.webp   (plat.png : coin-partenaires.svg rendu en 1376 x 1228, bords nets)
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

a = np.asarray(Image.open(sys.argv[1]).convert('RGBA')).astype(float)
a = np.pad(a, ((40, 40), (40, 40), (0, 0)))
alpha = a[..., 3] > 127
cols = {'encre': (11, 17, 32), 'peau1': (240, 174, 132), 'peau2': (255, 227, 199), 'jaune': (255, 214, 10), 'vert': (45, 212, 191), 'blanc': (246, 248, 252)}
beau = {'encre': (30, 40, 74), 'peau1': (238, 160, 112), 'peau2': (255, 218, 184), 'jaune': (255, 204, 0), 'vert': (30, 200, 178), 'blanc': (236, 240, 250)}
names = list(cols)
d = np.stack([((a[..., :3] - np.array(cols[n])) ** 2).sum(-1) for n in names])
lab = d.argmin(0)
H, W = alpha.shape


def dome(mask, r):
    """Hauteur d'un bord arrondi de rayon r (en pixels)."""
    e = np.minimum(nd.distance_transform_edt(mask), r)
    return np.sqrt(np.maximum(0, r * r - (r - e) ** 2))


# Volume de toute la silhouette, puis coussin de chaque couleur ; le contour d'encre forme un boudin.
h = dome(alpha, 70) * 0.55
for i, n in enumerate(names):
    m = alpha & (lab == i)
    h += dome(m, 26 if n == 'encre' else 46) * (0.75 if n == 'encre' else 0.8) * m
h = nd.gaussian_filter(h, 5)
gy, gx = np.gradient(h)
nrm = np.dstack([-gx, -gy, np.full_like(h, 0.9)])
nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
base = np.zeros((H, W, 3))
for i, n in enumerate(names):
    base[lab == i] = beau[n]
base = np.dstack([nd.gaussian_filter(base[..., k], 1.2) for k in range(3)]) / 255


def lit(v):
    v = np.array(v, float)
    v /= np.linalg.norm(v)
    return np.clip((nrm * v).sum(2), 0, 1)


key = lit((-0.5, -0.75, 0.75))
fill = lit((0.6, 0.3, 0.6))
half = lit((-0.3, -0.5, 1.0))
occ = np.clip(1 - (nd.gaussian_filter(h, 22) - h) / 34, 0.55, 1.08)
out = base * (0.34 + 0.72 * key + 0.16 * fill)[..., None] * occ[..., None]
out += (0.75 * half ** 60 + 0.16 * half ** 12)[..., None] * np.array([1, 1, 1])
# Reflet de bord doré, comme les autres icônes du site.
rim = lit((0.75, 0.6, 0.12)) ** 5 * (nd.distance_transform_edt(alpha) < 22)
out += rim[..., None] * np.array([1.0, 0.72, 0.1]) * 0.75
out = np.clip(out, 0, 1)
al = nd.gaussian_filter(alpha.astype(float), 1.2)
im = Image.fromarray((np.dstack([out, al]) * 255).astype('uint8'), 'RGBA').crop(Image.fromarray((al * 255).astype('uint8')).getbbox())
s = max(im.size)
sq = Image.new('RGBA', (s, s))
sq.paste(im, ((s - im.width) // 2, (s - im.height) // 2))
sq.resize((512, 512), Image.LANCZOS).save(sys.argv[2], quality=92)
