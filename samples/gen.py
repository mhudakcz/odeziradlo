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


# ---------------------------------------------------------------------------
# „Mobil fotí TV v obýváku“: místnost, TV s tmavým rámečkem v 3D perspektivě,
# rušivé světlé objekty (okno, lampa, obraz), rozmazání, šum, moaré, odlesk, JPEG.
# Pravda = 4 rohy aktivní plochy obrazovky (TL, TR, BR, BL) pro každý snímek.

def rot3(yaw, pitch, roll):
    y, p, r = map(math.radians, (yaw, pitch, roll))
    Ry = np.array([[math.cos(y), 0, math.sin(y)], [0, 1, 0], [-math.sin(y), 0, math.cos(y)]])
    Rx = np.array([[1, 0, 0], [0, math.cos(p), -math.sin(p)], [0, math.sin(p), math.cos(p)]])
    Rz = np.array([[math.cos(r), -math.sin(r), 0], [math.sin(r), math.cos(r), 0], [0, 0, 1]])
    return Rz @ Ry @ Rx

def project_tv(c, jit=(0, 0, 0, 0, 0)):
    """Promítne obrazovku (šířka 1, 16:9) a vnější hranu rámečku. Vrací (screen4, bezel4)."""
    pw, ph = c['res']; f = 0.78 * max(pw, ph) if pw < ph else 0.78 * pw
    R = rot3(c['yaw'] + jit[2], c['pitch'] + jit[3], c['roll'] + jit[4])
    D = f / (c['frac'] * min(pw, ph * 16 / 9) if pw >= ph else c['frac'] * pw)
    def proj(pts):
        out = []
        for x, y in pts:
            X = R @ np.array([x, y, 0.0]) + np.array([0, 0, D])
            out.append((f * X[0] / X[2], f * X[1] / X[2]))
        return out
    hw, hh, b = .5, .5 * 9 / 16, c['bezel']
    scr = proj([(-hw, -hh), (hw, -hh), (hw, hh), (-hw, hh)])
    bez = proj([(-hw - b, -hh - b), (hw + b, -hh - b), (hw + b, hh + b * 1.6), (-hw - b, hh + b * 1.6)])
    cx, cy = c['cx'] * pw + jit[0] * pw, c['cy'] * ph + jit[1] * ph
    mx = sum(p[0] for p in scr) / 4; my = sum(p[1] for p in scr) / 4
    sh = lambda ps: [(x - mx + cx, y - my + cy) for x, y in ps]
    return sh(scr), sh(bez)

def room_background(c, rr):
    pw, ph = c['res']
    yy, xx = np.mgrid[0:ph, 0:pw].astype(np.float32)
    wall = np.array(c['wall'], np.float32)
    a = wall * (1 - .35 * (yy / ph))[..., None] * np.ones(3)
    # nízkofrekvenční textura stěny
    tex = Image.fromarray((NP.random(( max(2, ph // 40), max(2, pw // 40))) * 255).astype(np.uint8)).resize((pw, ph), Image.BICUBIC)
    a += (np.asarray(tex, np.float32)[..., None] - 128) * .06
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(im)
    # podlaha
    fy = int(ph * c.get('floor', .86))
    d.rectangle([0, fy, pw, ph], fill=tuple(int(v * .7) for v in c['floorc']))
    return im, d

def draw_distractors(im, d, c, rr, tvbox):
    pw, ph = c['res']; s = min(pw, ph)
    x0, y0, x1, y1 = tvbox
    for kind in c.get('extra', []):
        if kind == 'window':
            ww, wh = s * rr.uniform(.25, .38), s * rr.uniform(.38, .55)
            wx = rr.choice([rr.uniform(0, max(1, x0 - ww - 10)), rr.uniform(min(pw - ww - 1, x1 + 10), pw - ww * .6)])
            wy = rr.uniform(ph * .05, ph * .25)
            box = [wx, wy, wx + ww, wy + wh]
            d.rectangle([box[0] - s * .02, box[1] - s * .02, box[2] + s * .02, box[3] + s * .02], fill=(205, 200, 190))
            g = np.linspace(255, 215, int(wh) + 1)
            for i, v in enumerate(g): d.line([(box[0], box[1] + i), (box[2], box[1] + i)], fill=(int(v * .93), int(v * .97), int(v)))
            for _ in range(3):
                tx, ty, tr = rr.uniform(box[0], box[2]), rr.uniform(box[1] + wh * .5, box[3]), s * rr.uniform(.03, .07)
                d.ellipse([tx - tr, ty - tr, tx + tr, ty + tr], fill=(rr.randint(60, 110), rr.randint(100, 140), rr.randint(60, 90)))
            mw = max(3, int(s * .012))
            d.line([((box[0] + box[2]) / 2, box[1]), ((box[0] + box[2]) / 2, box[3])], fill=(230, 228, 220), width=mw)
            d.line([(box[0], (box[1] + box[3]) / 2), (box[2], (box[1] + box[3]) / 2)], fill=(230, 228, 220), width=mw)
        elif kind == 'lamp':
            lx = rr.choice([rr.uniform(pw * .02, max(pw * .03, x0 - s * .15)), rr.uniform(min(pw * .97, x1 + s * .05), pw * .97)])
            ly = rr.uniform(ph * .3, ph * .6); lr = s * rr.uniform(.06, .1)
            d.line([(lx, ly), (lx, ph)], fill=(40, 36, 30), width=max(2, int(s * .01)))
            d.polygon([(lx - lr * .6, ly - lr), (lx + lr * .6, ly - lr), (lx + lr, ly + lr * .4), (lx - lr, ly + lr * .4)], fill=(255, 238, 200))
            c.setdefault('_glows', []).append((lx, ly - lr * .2, lr * 2.2, 160))
        elif kind == 'picture':
            pw2, ph2 = s * rr.uniform(.2, .3), s * rr.uniform(.13, .2)
            px = rr.choice([rr.uniform(0, max(1, x0 - pw2 - 20)), rr.uniform(min(pw - pw2 - 1, x1 + 20), pw - pw2)])
            py = rr.uniform(ph * .05, ph * .3)
            d.rectangle([px - 8, py - 8, px + pw2 + 8, py + ph2 + 8], fill=(25, 20, 18))
            for k in range(6):
                d.rectangle([px + k * pw2 / 6, py, px + (k + 1) * pw2 / 6, py + ph2], fill=tuple(rr.randint(60, 200) for _ in range(3)))
        elif kind == 'shelf':
            sx, sy = rr.uniform(0, pw * .8), rr.uniform(ph * .1, ph * .4)
            sw = s * rr.uniform(.2, .4)
            if sx < x1 and sx + sw > x0 and sy > y0 - 20 and sy < y1 + 20: continue
            d.rectangle([sx, sy, sx + sw, sy + s * .015], fill=(90, 70, 50))
            for k in range(int(sw // (s * .03))):
                bh = s * rr.uniform(.04, .08)
                d.rectangle([sx + k * s * .03, sy - bh, sx + k * s * .03 + s * .025, sy], fill=tuple(rr.randint(30, 180) for _ in range(3)))

def room_photo(clean, c, idx, scr, bez):
    pw, ph = c['res']; rr = random.Random(c['seed'] * 1000 + idx); nr = np.random.default_rng(c['seed'] * 1000 + idx)
    rr0 = random.Random(c['seed'])  # stejná místnost pro všechny snímky sezení
    im, d = room_background(c, rr0)
    xs, ys = [p[0] for p in bez], [p[1] for p in bez]
    tvbox = (min(xs), min(ys), max(xs), max(ys))
    c['_glows'] = []
    draw_distractors(im, d, c, rr0, tvbox)
    # stolek pod TV
    sw = (tvbox[2] - tvbox[0]) * 1.15; scx = (tvbox[0] + tvbox[2]) / 2
    sy0 = tvbox[3] + (tvbox[3] - tvbox[1]) * .04
    if sy0 < ph: d.rectangle([scx - sw / 2, sy0, scx + sw / 2, max(sy0, min(ph, tvbox[3] + (tvbox[3] - tvbox[1]) * .3))], fill=c['floorc'])
    # TV: textura = rámeček + obsah (zesílený jako emisní displej)
    B = int(1280 * c['bezel'])
    tex = Image.new('RGB', (1280 + 2 * B, 720 + int(B * 2.6)), c.get('bezelc', (14, 14, 16)))
    tex.paste(clean.point(lambda v: min(255, int(v * c.get('gain', 1.0) + c.get('lift', 0)))), (B, B))
    if B > 2:
        td = ImageDraw.Draw(tex)
        td.rectangle([0, 0, tex.width, B // 3], fill=tuple(min(255, v + 14) for v in c.get('bezelc', (14, 14, 16))))
    coeffs = find_coeffs(bez, [(0, 0), (tex.width, 0), (tex.width, tex.height), (0, tex.height)])
    warped = im.copy(); warped = tex.transform((pw, ph), Image.PERSPECTIVE, coeffs, Image.BICUBIC)
    mask = Image.new('L', (pw, ph), 0); ImageDraw.Draw(mask).polygon(bez, fill=255)
    im.paste(warped, (0, 0), mask)
    a = np.asarray(im).astype(np.float32)
    yy, xx = np.mgrid[0:ph, 0:pw].astype(np.float32)
    smask = Image.new('L', (pw, ph), 0); ImageDraw.Draw(smask).polygon(scr, fill=255)
    sm = np.asarray(smask, np.float32)[..., None] / 255
    tvm = np.asarray(mask, np.float32)[..., None] / 255
    if c.get('moire', 0):
        ang = .35 + c['seed'] * .07
        m = np.sin(2 * np.pi * (xx * math.cos(ang) + yy * math.sin(ang)) / 3.4)
        m2 = np.sin(2 * np.pi * (xx * math.cos(ang + .05) + yy * math.sin(ang + .05)) / 3.3)
        a *= 1 - (c['moire'] * (0.5 + 0.5 * m * m2))[..., None] * sm
    if c.get('bloom', 0):
        br = Image.fromarray(np.clip((a - 180) * 2, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(min(pw, ph) * .012))
        a += np.asarray(br, np.float32) * c['bloom']
    for gx, gy, gr, gi in c['_glows']:
        a += (gi * np.exp(-(((xx - gx) ** 2 + (yy - gy) ** 2) / (gr ** 2))))[..., None] * np.array([1, .93, .8])
    if c.get('glare', 0):  # odraz okna/lampy na lesklé obrazovce
        gx = tvbox[0] + (tvbox[2] - tvbox[0]) * (c.get('glarex', .65) + rr.uniform(-.02, .02))
        gy = tvbox[1] + (tvbox[3] - tvbox[1]) * .4
        sx, sy = (tvbox[2] - tvbox[0]) * .12, (tvbox[3] - tvbox[1]) * .45
        g = np.exp(-(((xx - gx) / sx) ** 2 + ((yy - gy) / sy) ** 2))
        a += (c['glare'] * 170 * g)[..., None] * tvm
    light = 1 - c.get('vign', .3) * (((xx / pw - .5) ** 2 + (yy / ph - .5) ** 2) * 1.8)
    a *= np.clip(light, .3, 1.1)[..., None]
    a *= np.array(c.get('tint', (1, 1, 1)), np.float32)
    a += nr.normal(0, c['noise'], a.shape) + nr.normal(0, c['noise'] * .5, a.shape[:2])[..., None]
    out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    if c.get('motion', 0):
        L = int(c['motion']); arr = np.asarray(out, np.float32); acc = np.zeros_like(arr)
        for k in range(L): acc += np.roll(arr, k - L // 2, axis=1)
        out = Image.fromarray((acc / L).astype(np.uint8))
    out = out.filter(ImageFilter.GaussianBlur(c['blur']))
    return out

ROOM_SESSIONS = [
    dict(id='R1', name='zblízka, skoro zepředu', res=(1920, 1080), frac=.80, yaw=6, pitch=3, roll=-1, cx=.5, cy=.48, bezel=.012,
         wall=(150, 140, 125), floorc=(95, 70, 50), extra=['shelf'], blur=.8, noise=4, moire=.04, glare=.15, jpeg=85, gain=1.0),
    dict(id='R2', name='šikmo zleva + lampa', res=(1280, 720), frac=.62, yaw=34, pitch=6, roll=2, cx=.55, cy=.46, bezel=.02,
         wall=(110, 105, 100), floorc=(80, 60, 45), extra=['lamp', 'shelf'], blur=1.0, noise=7, moire=.08, glare=.25, jpeg=70, gain=1.05),
    dict(id='R3', name='z gauče, daleko + okno', res=(1920, 1080), frac=.40, yaw=-12, pitch=-4, roll=1, cx=.42, cy=.5, bezel=.025,
         wall=(170, 165, 155), floorc=(110, 85, 60), extra=['window', 'picture'], blur=1.1, noise=9, moire=.06, glare=.2, jpeg=70, gain=1.0),
    dict(id='R4', name='šikmo zprava, odlesk, moaré, rozmazané', res=(1280, 720), frac=.70, yaw=-28, pitch=8, roll=-3, cx=.5, cy=.5, bezel=.015,
         wall=(90, 88, 95), floorc=(60, 50, 40), extra=['window'], blur=1.7, noise=10, moire=.16, glare=.55, glarex=.35, jpeg=50, gain=1.0, motion=3),
    dict(id='R5', name='mobil na výšku', res=(1080, 1920), frac=.92, yaw=10, pitch=-5, roll=3, cx=.5, cy=.45, bezel=.018,
         wall=(130, 120, 110), floorc=(90, 70, 50), extra=['lamp', 'picture'], blur=1.0, noise=6, moire=.08, glare=.2, jpeg=75, gain=1.0),
    dict(id='R6', name='tma, přeexponovaná obrazovka', res=(1280, 720), frac=.66, yaw=18, pitch=10, roll=5, cx=.48, cy=.52, bezel=.02,
         wall=(40, 38, 42), floorc=(30, 25, 20), extra=['lamp'], blur=1.2, noise=12, moire=.1, glare=.1, jpeg=60, gain=1.25, lift=20, bloom=.5, vign=.5),
]

def random_session(k):
    rr = random.Random(900 + k)
    portrait = rr.random() < .15
    res = rr.choice([(1920, 1080), (1280, 720), (960, 540)])
    if portrait: res = (res[1], res[0])
    return dict(id=f'D{k:02d}', name='náhodný', res=res, frac=rr.uniform(.3, .92), yaw=rr.uniform(-40, 40), pitch=rr.uniform(-12, 12),
                roll=rr.uniform(-7, 7), cx=rr.uniform(.4, .6), cy=rr.uniform(.4, .58), bezel=rr.uniform(.006, .03),
                wall=tuple(rr.randint(30, 190) for _ in range(3)), floorc=tuple(rr.randint(30, 120) for _ in range(3)),
                extra=rr.sample(['window', 'lamp', 'picture', 'shelf'], rr.randint(0, 3)), blur=rr.uniform(.5, 2.2),
                noise=rr.uniform(3, 14), moire=rr.uniform(0, .18), glare=rr.uniform(0, .6), glarex=rr.uniform(.25, .75),
                jpeg=rr.randint(40, 88), gain=rr.uniform(.85, 1.3), lift=rr.choice([0, 0, 15, 30]), bloom=rr.choice([0, 0, .3, .6]),
                vign=rr.uniform(.1, .5), motion=rr.choice([0, 0, 0, 3, 5]), seed=900 + k)

def fit_frac(c):
    """Zmenší TV, kdyby přesahovala snímek."""
    pw, ph = c['res']
    for _ in range(30):
        _, bez = project_tv(c)
        if all(.02 * pw <= x <= .98 * pw and .02 * ph <= y <= .98 * ph for x, y in bez): return
        c['frac'] *= .95

def gen_rooms(truth):
    seq = frames(); base = os.path.join(OUT, 'R'); os.makedirs(base, exist_ok=True)
    room = dict(sessions=[], detect=[])
    for si, c in enumerate(ROOM_SESSIONS):
        c = dict(c); c['seed'] = 50 + si; fit_frac(c)
        d = os.path.join(base, c['id']); os.makedirs(d, exist_ok=True)
        for f in os.listdir(d): os.remove(os.path.join(d, f))
        files, corners = [], []
        jr = random.Random(c['seed'])
        for i, fr in enumerate(seq):
            jit = (jr.gauss(0, .003), jr.gauss(0, .003), jr.gauss(0, .3), jr.gauss(0, .3), jr.gauss(0, .25))
            scr, bez = project_tv(c, jit)
            im = room_photo(render(fr), c, i, scr, bez)
            fn = f'{i:03d}.jpg'; im.save(os.path.join(d, fn), quality=c['jpeg']); files.append(fn)
            corners.append([[round(x, 2), round(y, 2)] for x, y in scr])
        room['sessions'].append(dict(id=c['id'], name=c['name'], res=list(c['res']), files=files, corners=corners,
                                     params={k: v for k, v in c.items() if not k.startswith('_')}))
        print('session', c['id'], c['name'])
    d = os.path.join(base, 'D'); os.makedirs(d, exist_ok=True)
    for f in os.listdir(d): os.remove(os.path.join(d, f))
    pick = [i for i, f in enumerate(seq)]
    for k in range(60):
        c = random_session(k); fit_frac(c)
        fi = pick[k % len(pick)]
        scr, bez = project_tv(c)
        im = room_photo(render(seq[fi]), c, 0, scr, bez)
        fn = f'{c["id"]}.jpg'; im.save(os.path.join(d, fn), quality=c['jpeg'])
        room['detect'].append(dict(file=fn, res=list(c['res']), frame=fi, corners=[[round(x, 2), round(y, 2)] for x, y in scr],
                                   params={k2: v for k2, v in c.items() if not k2.startswith('_')}))
    truth['room'] = room

def main():
    import sys
    os.makedirs(OUT, exist_ok=True)
    if len(sys.argv) > 1 and sys.argv[1] == 'room':  # jen místnost, zbytek truth.json zůstane
        truth = json.load(open(os.path.join(OUT, 'truth.json')))
        gen_rooms(truth)
        json.dump(truth, open(os.path.join(OUT, 'truth.json'), 'w'), indent=1, ensure_ascii=False)
        return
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
    gen_rooms(truth)
    json.dump(truth, open(os.path.join(OUT, 'truth.json'), 'w'), indent=1, ensure_ascii=False)
    print('frames', len(seq))

if __name__ == '__main__':
    main()
