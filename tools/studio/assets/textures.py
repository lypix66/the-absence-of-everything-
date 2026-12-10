"""Texture helpers for the asset pipeline (run with python3 -I).
  resize <dir> <max>                 downscale every jpg/png in <dir> (recursive) to <max> px, in place
  pack <out_prefix> <size> <color> <normal> [rough] [ao] [metal]
                                     write <out>_diff.jpg, <out>_nor.jpg, <out>_arm.jpg (AO/Rough/Metal packed)
  unzip <zip> <dir>                  safe extraction (no absolute paths, no '..', size cap)"""
import sys, os, zipfile
from PIL import Image

def resize(d, mx):
    n = 0
    for root, _, files in os.walk(d):
        for f in files:
            if not f.lower().endswith(('.jpg', '.jpeg', '.png')): continue
            p = os.path.join(root, f); im = Image.open(p)
            if max(im.size) <= mx: continue
            s = mx / max(im.size); im = im.resize((max(1, round(im.size[0] * s)), max(1, round(im.size[1] * s))), Image.LANCZOS)
            if f.lower().endswith('.png'): im.save(p, optimize=True)
            else: im.convert('RGB').save(p, quality=85, optimize=True)
            n += 1
    print(f'resized {n}')

def pack(out, size, color, normal, rough=None, ao=None, metal=None):
    size = int(size)
    def load(p, mode, default):
        if p and p != '-' and os.path.exists(p): return Image.open(p).convert(mode).resize((size, size), Image.LANCZOS)
        return Image.new(mode, (size, size), default)
    load(color, 'RGB', (128, 128, 128)).save(out + '_diff.jpg', quality=84, optimize=True)
    load(normal, 'RGB', (128, 128, 255)).save(out + '_nor.jpg', quality=88, optimize=True)
    Image.merge('RGB', (load(ao, 'L', 255), load(rough, 'L', 200), load(metal, 'L', 0))).save(out + '_arm.jpg', quality=86, optimize=True)
    print('packed', out)

def unzip(z, d, cap=200 * 1024 * 1024):
    total = 0
    with zipfile.ZipFile(z) as zf:
        for i in zf.infolist():
            name = i.filename
            if name.startswith(('/', '\\')) or '..' in name.replace('\\', '/').split('/'): raise SystemExit(f'refused path {name}')
            total += i.file_size
            if total > cap: raise SystemExit('archive too large')
        zf.extractall(d)
    print('extracted', len(os.listdir(d)))

if __name__ == '__main__':
    cmd, *a = sys.argv[1:]
    {'resize': lambda: resize(a[0], int(a[1])), 'pack': lambda: pack(*a), 'unzip': lambda: unzip(a[0], a[1])}[cmd]()
