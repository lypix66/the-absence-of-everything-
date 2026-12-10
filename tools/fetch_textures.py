"""Re-download the CC0 Poly Haven textures (1K) and rebuild the 512 px game copies.
Usage: python3 tools/fetch_textures.py"""
import json, subprocess, os
from PIL import Image
IDS = ['mossy_cobblestone', 'marble_tiles', 'plastered_stone_wall', 'large_sandstone_blocks', 'clay_roof_tiles_02', 'wood_planks', 'mossy_rock']
SRC, DST = 'assets/textures', 'src/assets/textures'
def get(url, dst=None):
    cmd = ['curl', '-sSL', '-A', 'Mozilla/5.0 (asset-fetch)', url]
    if dst: subprocess.run(cmd + ['-o', dst], check=True); return
    return json.loads(subprocess.run(cmd, check=True, capture_output=True).stdout)
os.makedirs(SRC, exist_ok=True); os.makedirs(DST, exist_ok=True)
for i in IDS:
    files = get(f'https://api.polyhaven.com/files/{i}')
    for key, m in [('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm')]:
        p = f'{SRC}/{i}_{m}.jpg'
        get(files[key]['1k']['jpg']['url'], p)
        Image.open(p).convert('RGB').resize((512, 512), Image.LANCZOS).save(f'{DST}/{i}_{m}.jpg', quality=84, optimize=True)
    print(i)
