# Monte les images de site-films.mjs en vidéo MP4 (H.264, 30 i/s, 645 px de large) avec la barre d'état iOS (10:38).
#   FFMPEG=/chemin/ffmpeg python3 e2e/site-films-encode.py radar cal ligue
import os, subprocess, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); FILMS = HERE + '/out/films/'
SITE = os.path.abspath(HERE + '/../../../web/decouvrir/assets/')
FF = os.environ.get('FFMPEG', 'ffmpeg'); W, TOP, HT = 644, 96, 1396  # largeur et hauteur paires (H.264 en 4:2:0)
for name in sys.argv[1:]:
    d = FILMS + name + '/'
    rows = [l.split() for l in open(d + 'times.txt') if l.strip()]
    with open(d + 'concat.txt', 'w') as f:
        for i, (n, t) in enumerate(rows):
            nxt = float(rows[i + 1][1]) if i + 1 < len(rows) else float(t) + 1 / 30
            f.write("file '%s'\nduration %.4f\n" % (d + n, max(0.001, nxt - float(t))))
        f.write("file '%s'\n" % (d + rows[-1][0]))
    im = Image.open(d + rows[0][0]).convert('RGB'); c = im.resize((1, 1), Image.BOX, box=(0, 0, im.width, 8)).getpixel((0, 0))
    color = '0x%02x%02x%02x' % c
    out = SITE + '/video/app-' + name + '.mp4'; os.makedirs(os.path.dirname(out), exist_ok=True)
    vf = '[0:v]scale=%d:1300:flags=lanczos,setsar=1,pad=%d:%d:0:%d:color=%s,fps=30[b];[1:v]scale=644:-1[s];[b][s]overlay=0:0,format=yuv420p' % (W, W, HT, TOP, color)
    subprocess.run([FF, '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', d + 'concat.txt', '-i', SITE + '/img/ecrans/barre-etat.png',
                    '-filter_complex', vf, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-movflags', '+faststart', out], check=True)
    poster = SITE + '/video/app-' + name + '.jpg'
    subprocess.run([FF, '-v', 'error', '-y', '-i', out, '-frames:v', '1', '-q:v', '4', poster], check=True)
    print(name, color, os.path.getsize(out) // 1024, 'Ko')
