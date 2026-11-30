"""Generátor testovacích snímků: čisté screenshoty (baseline) + „mobil fotí TV“ v několika úrovních.
Výstup: samples/out/L{0..4}/NNN.{png|jpg}, samples/out/truth.json"""
import json, math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

R = random.Random(7)
NP = np.random.default_rng(7)
FD = '/usr/share/fonts/truetype/sand-box/google/'
F_PIX = FD + 'Pixelify Sans/PixelifySans-VariableFont_wght.ttf'
F_NUN = FD + 'Nunito/Nunito-VariableFont_wght.ttf'
F_INT = FD + 'Inter/Inter-VariableFont_opsz,wght.ttf'
W, H = 1280, 720
OUT = os.path.join(os.path.dirname(__file__), 'out')

def font(p, size, wght=None):
    f = ImageFont.truetype(p, size)
    if wght:
        try: f.set_variation_by_axes([wght] if 'Pixelify' in p or 'Nunito' in p else [14, wght])
        except Exception: pass
    return f

# Scéna A – „Switch RPG“: jmenovka nad boxem, pixelové písmo
SCENE_A = [
    ("Mira", "Oh, you finally woke up! The village elder wants to see you right away."),
    ("Mira", "He said the old bridge to the forest collapsed last night."),
    ("Elder Toma", "Traveler, our supplies are running low. Please bring three sacks of flour from the mill."),
    ("Elder Toma", "Be careful near the river. Wolves have been seen after sunset."),
    ("Mira", "I will wait for you at the inn. Don't forget the lantern!"),
]
# Scéna B – „GTA“: titulky bez boxu „NAME: text“, telefon vpravo
SCENE_B = [
    ("Lucia", "We need a car that nobody will recognize. Something boring."),
    ("Jason", "Boring I can do. Give me an hour and meet me at the marina."),
    ("Lucia", "And keep your phone on this time. I'm serious."),
]
PHONE = ("Cal", [
    "Hey, the boat guy wants cash only.",
    "Meet him at pier 9 after midnight.",
    "Don't bring Jason's cousin again.",
])

def background(seed):
    rr = random.Random(seed)
    a = np.linspace(0, 1, H)[:, None]
    top = np.array([rr.randint(40, 120), rr.randint(90, 170), rr.randint(150, 230)])
    bot = np.array([rr.randint(30, 90), rr.randint(90, 150), rr.randint(30, 80)])
    img = (top * (1 - a[..., None]) + bot * a[..., None]) * np.ones((H, W, 3))
    im = Image.fromarray(img.astype(np.uint8))
    d = ImageDraw.Draw(im)
    for _ in range(14):
        x, y, s = rr.randint(0, W), rr.randint(200, H), rr.randint(30, 160)
        c = tuple(rr.randint(20, 200) for _ in range(3))
        d.rectangle([x, y - s, x + s * rr.uniform(.5, 1.5), y], fill=c)
    return im

def wrap(d, text, f, maxw):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=f) <= maxw: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def draw_rpg_box(im, name, text):
    d = ImageDraw.Draw(im)
    f, fn = font(F_PIX, 34, 500), font(F_PIX, 30, 700)
    x0, y0, x1, y1 = 90, 500, 1190, 690
    d.rounded_rectangle([x0, y0, x1, y1], 14, fill=(18, 24, 64), outline=(240, 240, 255), width=5)
    nw = d.textlength(name, font=fn) + 40
    d.rounded_rectangle([x0 + 20, y0 - 44, x0 + 20 + nw, y0 + 6], 10, fill=(200, 70, 60), outline=(240, 240, 255), width=4)
    d.text((x0 + 40, y0 - 38), name, font=fn, fill=(255, 255, 255))
    for i, l in enumerate(wrap(d, text, f, x1 - x0 - 70)[:3]):
        d.text((x0 + 36, y0 + 26 + i * 50), l, font=f, fill=(250, 250, 250))

def draw_subtitle(im, name, text):
    d = ImageDraw.Draw(im)
    f = font(F_INT, 34, 600)
    lines = wrap(d, f"{name.upper()}: {text}", f, 1000)
    for i, l in enumerate(lines):
        tw = d.textlength(l, font=f)
        d.text(((W - tw) / 2, 590 + i * 46), l, font=f, fill=(255, 255, 255), stroke_width=3, stroke_fill=(0, 0, 0))

def draw_phone(im, sender, msgs):
    d = ImageDraw.Draw(im)
    x0, y0, x1, y1 = 900, 50, 1200, 470
    d.rounded_rectangle([x0 - 12, y0 - 12, x1 + 12, y1 + 12], 34, fill=(15, 15, 15))
    d.rounded_rectangle([x0, y0, x1, y1], 26, fill=(236, 238, 242))
    d.rectangle([x0, y0 + 20, x1, y0 + 70], fill=(210, 214, 222))
    d.text((x0 + 24, y0 + 28), sender, font=font(F_INT, 26, 700), fill=(20, 20, 20))
    f = font(F_INT, 21, 500); y = y0 + 90
    for m in msgs:
        ls = wrap(d, m, f, x1 - x0 - 70)
        h = 28 * len(ls) + 18
        d.rounded_rectangle([x0 + 14, y, x1 - 30, y + h], 14, fill=(255, 255, 255))
        for i, l in enumerate(ls): d.text((x0 + 26, y + 9 + i * 28), l, font=f, fill=(25, 25, 25))
        y += h + 14

def frames():
    """Sekvence snímků (čistých). Každá replika: rozepsaná, 2× plná; mezi scénami prázdný snímek."""
    seq = []
    for k, (n, t) in enumerate(SCENE_A):
        bg = 100 + k
        seq.append(dict(bg=bg, kind='rpg', name=n, text=t[: len(t) // 2]))
        seq += [dict(bg=bg, kind='rpg', name=n, text=t)] * 2
    seq += [dict(bg=200, kind='none')] * 2
    for k, (n, t) in enumerate(SCENE_B):
        nmsg = min(len(PHONE[1]), k + 1)
        seq += [dict(bg=300, kind='sub', name=n, text=t, phone=nmsg)] * 2
    seq += [dict(bg=300, kind='none', phone=3)] * 2
    return seq

def render(fr):
    im = background(fr['bg'])
    if fr['kind'] == 'rpg': draw_rpg_box(im, fr['name'], fr['text'])
    if fr['kind'] == 'sub': draw_subtitle(im, fr['name'], fr['text'])
    if fr.get('phone'): draw_phone(im, PHONE[0], PHONE[1][: fr['phone']])
    return im

LEVELS = {  # tv = podíl šířky fotky, který TV zabírá
    1: dict(res=(1920, 1080), tv=.88, skew=.04, rot=1.0, blur=.7, noise=4, moire=.05, glare=.25, light=.15, jpeg=85),
    2: dict(res=(1280, 720), tv=.80, skew=.08, rot=2.5, blur=1.1, noise=8, moire=.10, glare=.45, light=.30, jpeg=60),
    3: dict(res=(960, 540), tv=.74, skew=.13, rot=4.0, blur=1.5, noise=12, moire=.15, glare=.6, light=.40, jpeg=45),
    4: dict(res=(720, 405), tv=.70, skew=.17, rot=6.0, blur=1.9, noise=16, moire=.20, glare=.75, light=.50, jpeg=32),
}

def corners_for(lv):
    p = LEVELS[lv]; pw, ph = p['res']; rr = random.Random(lv * 11)
    tw, th = pw * p['tv'], pw * p['tv'] * 9 / 16
    cx, cy = pw / 2 + rr.uniform(-.03, .03) * pw, ph / 2 + rr.uniform(-.02, .02) * ph
    s = p['skew']  # „pohled zboku“: levá hrana vyšší než pravá
    pts = [(-tw / 2, -th / 2 * (1 + s)), (tw / 2, -th / 2 * (1 - s)), (tw / 2, th / 2 * (1 - s)), (-tw / 2, th / 2 * (1 + s))]
    pts = [(x * (1 - s * .6) if x < 0 else x, y) for x, y in pts]
    a = math.radians(p['rot'])
    return [(cx + x * math.cos(a) - y * math.sin(a), cy + x * math.sin(a) + y * math.cos(a)) for x, y in pts]

def find_coeffs(dst_pts, src_pts):
    A, B = [], []
    for (x, y), (u, v) in zip(dst_pts, src_pts):
        A.append([x, y, 1, 0, 0, 0, -u * x, -u * y]); B.append(u)
        A.append([0, 0, 0, x, y, 1, -v * x, -v * y]); B.append(v)
    return np.linalg.solve(np.array(A, float), np.array(B, float)).tolist()

def photograph(clean, lv, idx):
    p = LEVELS[lv]; pw, ph = p['res']; rr = np.random.default_rng(lv * 1000 + idx)
    cs = corners_for(lv)
    jit = [(x + rr.normal(0, .6), y + rr.normal(0, .6)) for x, y in cs]  # ruka/stativ se mírně hýbe
    # obraz TV s rámečkem (bezel), pak perspektiva do fotky
    coeffs = find_coeffs(jit, [(0, 0), (W, 0), (W, H), (0, H)])
    room = Image.new('RGB', (pw, ph), (38, 34, 30))
    rd = ImageDraw.Draw(room)
    rd.rectangle([0, int(ph * .8), pw, ph], fill=(70, 55, 40))  # stolek
    bez = [(x + (x - pw / 2) * .025, y + (y - ph / 2) * .035) for x, y in jit]
    rd.polygon(bez, fill=(12, 12, 14))
    warped = clean.transform((pw, ph), Image.PERSPECTIVE, coeffs, Image.BICUBIC, fillcolor=None)
    mask = Image.new('L', (pw, ph), 0); ImageDraw.Draw(mask).polygon(jit, fill=255)
    room.paste(warped, (0, 0), mask)
    a = np.asarray(room).astype(np.float32)
    yy, xx = np.mgrid[0:ph, 0:pw].astype(np.float32)
    # moaré (interference mřížky pixelů TV s čipem)
    ang = .35 + lv * .1
    m = np.sin(2 * np.pi * (xx * math.cos(ang) + yy * math.sin(ang)) / (3.1 + lv * .3))
    m2 = np.sin(2 * np.pi * (xx * math.cos(ang + .05) + yy * math.sin(ang + .05)) / (3.0 + lv * .3))
    a *= (1 - p['moire'] * (0.5 + 0.5 * m * m2))[..., None]
    # nerovnoměrné světlo (vinětace + gradient)
    light = 1 - p['light'] * (((xx / pw - .3) ** 2 + (yy / ph - .4) ** 2) * 1.6)
    a *= np.clip(light, .3, 1.2)[..., None]
    # odlesk (okno/lampa) – světlá skvrna
    gx, gy = pw * (.62 + rr.uniform(-.05, .05)), ph * (.55 + rr.uniform(-.05, .05))
    g = np.exp(-(((xx - gx) / (pw * .16)) ** 2 + ((yy - gy) / (ph * .22)) ** 2))
    a += (p['glare'] * 200 * g)[..., None]
    a += rr.normal(0, p['noise'], a.shape)
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    im = im.filter(ImageFilter.GaussianBlur(p['blur']))
    return im, cs

def main():
    os.makedirs(OUT, exist_ok=True)
    seq = frames()
    truth = dict(
        dialog=[dict(speaker=n, text=t) for n, t in SCENE_A + SCENE_B],
        phone=dict(sender=PHONE[0], messages=PHONE[1]),
        frames=len(seq), levels={},
        roi=dict(dialog=dict(x=.05, y=.62, w=.90, h=.36), phone=dict(x=.69, y=.04, w=.27, h=.63)),
    )
    for lv in range(0, 5):
        d = os.path.join(OUT, f'L{lv}'); os.makedirs(d, exist_ok=True)
        for f in os.listdir(d): os.remove(os.path.join(d, f))
        files = []
        for i, fr in enumerate(seq):
            clean = render(fr)
            if lv == 0:
                fn = f'{i:03d}.png'; clean.save(os.path.join(d, fn)); cs = None
            else:
                im, cs = photograph(clean, lv, i)
                fn = f'{i:03d}.jpg'; im.save(os.path.join(d, fn), quality=LEVELS[lv]['jpeg'])
            files.append(fn)
        truth['levels'][lv] = dict(files=files, corners=[list(map(float, c)) for c in cs] if lv else None,
                                   res=list(LEVELS[lv]['res']) if lv else [W, H], params=LEVELS.get(lv))
    truth['frameTruth'] = [dict(kind=fr['kind'], speaker=fr.get('name'), text=fr.get('text'),
                                full=fr.get('text') in [t for _, t in SCENE_A + SCENE_B],
                                phone=PHONE[1][: fr.get('phone', 0)]) for fr in seq]
    json.dump(truth, open(os.path.join(OUT, 'truth.json'), 'w'), indent=1, ensure_ascii=False)
    print('frames', len(seq))

if __name__ == '__main__':
    main()
