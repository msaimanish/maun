"""Turns MakeHuman's open human model (CC0, so anyone may use it for anything) into the small files the game loads.
python scripts/build_people.py FOLDER     FOLDER holds MakeHuman's base.obj, default.mhskel, default_weights.mhw and targets
Writes people.json, people.bin and the skin pictures to web/public/people."""
import json
import pathlib
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

FROM = pathlib.Path(sys.argv[1])
TO = pathlib.Path(__file__).resolve().parent.parent / "web" / "public" / "people"
BODY = 13380  # the points of the skin come first; the rest are eyes, teeth and guides
METRES, SMALL = 2 / 32767, 0.1 / 32767  # one step of a stored position, and of a stored movement

def read_obj():
    at, uv, faces, group = [], [], {}, None
    for l in (FROM / "base.obj").read_text().splitlines():
        p = l.split()
        if not p:
            continue
        if p[0] == "v":
            at.append([float(x) for x in p[1:4]])
        elif p[0] == "vt":
            uv.append([float(x) for x in p[1:3]])
        elif p[0] == "g":
            group = p[1]
        elif p[0] == "f":
            faces.setdefault(group, []).append([tuple(int(x) - 1 for x in q.split("/")[:2]) for q in p[1:]])
    return np.array(at), np.array(uv), faces

def target(name):
    out = np.zeros_like(BASE)
    for l in (FROM / f"{name}.target").read_text().splitlines():
        if l.strip() and l[0] != "#":
            p = l.split()
            out[int(p[0])] = [float(x) for x in p[1:4]]
    return out

BASE, UV, FACES = read_obj()
SKELETON = json.loads((FROM / "default.mhskel").read_text())
WEIGHTS = json.loads((FROM / "default_weights.mhw").read_text())["weights"]

# ---- The bones the game uses. Every other bone's weight goes to its nearest ancestor here.
BONES = {"hips": ("spine05", None), "spine": ("spine03", "hips"), "chest": ("spine02", "spine"), "neck": ("neck01", "chest"), "head": ("neck03", "neck")}
for s in "LR":
    BONES |= {f"collar{s}": (f"clavicle.{s}", "chest"), f"upper{s}": (f"upperarm01.{s}", f"collar{s}"), f"lower{s}": (f"lowerarm01.{s}", f"upper{s}"),
              f"hand{s}": (f"wrist.{s}", f"lower{s}"), f"thigh{s}": (f"upperleg01.{s}", "hips"), f"shin{s}": (f"lowerleg01.{s}", f"thigh{s}"), f"foot{s}": (f"foot.{s}", f"shin{s}")}
NAMES = list(BONES)
OWNER = {theirs: ours for ours, (theirs, _) in BONES.items()}

def owner(bone):
    while bone and bone not in OWNER:
        bone = SKELETON["bones"][bone]["parent"]
    return OWNER.get(bone, "hips")

def joint(at, bone, end="head"):
    return at[SKELETON["joints"][SKELETON["bones"][bone][end]]].mean(0)

full = np.zeros((len(BASE), len(NAMES)))
for bone, rows in WEIGHTS.items():
    for i, w in rows:
        full[i, NAMES.index(owner(bone))] += w
for group, ours in (("helper-upper-teeth", "head"), ("helper-lower-teeth", "head"), ("helper-tongue", "head")):
    for f in FACES[group]:
        for i, _ in f:
            full[i] = 0
            full[i, NAMES.index(ours)] = 1
full[full.sum(1) == 0, NAMES.index("head")] = 1
# The top of the body's neck turns with the head, so the two always meet.
high = np.clip((BASE[:, 1] + 0.35 * np.clip(0.35 - BASE[:, 2], -0.6, 0.6) - 5.95) / 0.32, 0, 1)
high = (high * high * (3 - 2 * high) * (np.abs(BASE[:, 0]) < 1.1) * (np.arange(len(BASE)) < BODY))[:, None]
full = full / full.sum(1, keepdims=True) * (1 - high)
full[:, NAMES.index("neck")] += high[:, 0]
order = np.argsort(-full, 1)[:, :4]
best = np.take_along_axis(full, order, 1)
best /= best.sum(1, keepdims=True)

# ---- The people.
def mix(age, sex, *more):
    out = BASE + 0.8 * target(f"caucasian-{sex}-{age}")
    asian = FROM / f"asian-{sex}-{age}.target"
    out += 0.2 * target(asian.stem if asian.exists() else f"caucasian-{sex}-{age}")
    for name, much in more:
        out += much * target(name)
    return out

MAN = mix("young", "male")
SHAPES = {
    "man": MAN,
    "strong": mix("young", "male", ("universal-male-young-maxmuscle-averageweight", 0.55)),
    "heavy": mix("young", "male", ("universal-male-young-averagemuscle-maxweight", 0.6), ("universal-male-young-maxmuscle-averageweight", 0.3)),
    "elder": mix("old", "male"),
    "gaunt": mix("old", "male", ("universal-male-old-minmuscle-minweight", 0.7)),
    "woman": mix("young", "female"),
    "crone": mix("old", "female"),
    "child": mix("child", "male"),
}

def bump(at, centre, wide, push):
    """Moves everything near a point, on both sides of the face."""
    out = at.copy()
    for side in (1, -1):
        c = np.array(centre) * [side, 1, 1]
        near = np.exp(-(((at - c) / np.array(wide)) ** 2).sum(1))[:, None]
        out += near * np.array(push) * [side, 1, 1]
        if centre[0] == 0:
            break
    return out

def corner(at, like):
    """The same place on another face: the point of MAN nearest to `like`, wherever it went."""
    return at[np.linalg.norm(MAN[:BODY] - np.array(like), axis=1).argmin()]

# Betaal: an old man, starved, with a hooked nose, sunken cheeks and long ears.
ghost = mix("old", "male", ("universal-male-old-minmuscle-minweight", 1.25))
eye = lambda at, side="l": np.mean([at[i] for f in FACES[f"helper-{side}-eye"] for i, _ in f], 0)
for like, wide, push in [
    ((0.42, 7.5, 0.95), (0.2, 0.24, 0.3), (-0.07, 0, -0.13)),   # hollow cheeks
    ((0.5, 7.76, 0.9), (0.17, 0.09, 0.25), (0.04, 0.02, 0.06)),  # cheekbones
    ((0.32, 8.1, 1.1), (0.24, 0.06, 0.2), (0, -0.02, 0.07)),     # a heavy brow
    ((0, 7.72, 1.5), (0.09, 0.12, 0.3), (0, 0.02, 0.09)), ((0, 7.5, 1.55), (0.1, 0.07, 0.25), (0, -0.07, 0.05)),  # a hooked nose
    ((0, 6.95, 1.15), (0.17, 0.13, 0.3), (0, -0.09, 0.1)),       # a long chin
    ((0.6, 8.3, 0.7), (0.15, 0.2, 0.3), (-0.05, 0, -0.03)),      # temples
]:
    ghost = bump(ghost, corner(ghost, like), wide, push)
ear = (np.abs(MAN[:, 0]) > 0.735) & (MAN[:, 1] > 7.5) & (MAN[:, 1] < 8.2) & (MAN[:, 2] > -0.3) & (MAN[:, 2] < 0.65)
up = np.clip((MAN[:, 1] - 7.72) / 0.34, 0, 1.2) ** 1.7 * ear * np.clip((np.abs(MAN[:, 0]) - 0.735) / 0.06, 0, 1)
ghost += np.stack([np.sign(MAN[:, 0]) * up * 0.09, up * 0.3, -up * 0.12], 1)
SHAPES["ghost"] = ghost

# ---- Where hair grows, from 0 to 1, worked out once on MAN because every shape shares the same points.
ys = lambda a, line: np.interp(a, *zip(*line))
around = np.arctan2(np.abs(MAN[:, 0]), MAN[:, 2] - 0.35)
def grows(line, soft=0.09):
    return np.clip((MAN[:, 1] - ys(around, line)) / soft, 0, 1) * (MAN[:, 1] > 6.9) * (np.arange(len(MAN)) < BODY) * ~((MAN[:, 1] < 7.9) & (MAN[:, 2] > -0.1) & (np.abs(MAN[:, 0]) < 0.6)) * ~(ear & (np.abs(MAN[:, 0]) > 0.76))
HAIR = {
    "man": grows([(0, 8.47), (0.35, 8.45), (0.62, 8.42), (0.8, 8.22), (0.98, 8.12), (1.12, 7.86), (1.28, 7.9), (1.42, 8.06), (1.75, 8.02), (1.98, 7.6), (2.4, 7.3), (3.15, 7.2)]),
    "woman": grows([(0, 8.52), (0.35, 8.47), (0.62, 8.33), (0.8, 8.2), (0.98, 8.02), (1.12, 7.9), (1.28, 7.98), (1.42, 8.06), (1.75, 8.0), (1.98, 7.55), (2.4, 7.2), (3.15, 7.05)]),
}

# ---- Faces. A point is split where the skin's picture has a seam.
split, source, coords = {}, [], []
def number(corner_):
    if corner_ not in split:
        split[corner_] = len(source)
        source.append(corner_[0])
        coords.append(UV[corner_[1]])
    return split[corner_]

def triangles(faces):
    out = []
    for f in faces:
        n = [number(c) for c in f]
        out += [n[0], n[1], n[2]] + ([n[0], n[2], n[3]] if len(n) == 4 else [])
    return out

arm = [NAMES.index(f"{b}{s}") for b in ("upper", "lower", "hand") for s in "LR"]
leg = [NAMES.index(f"{b}{s}") for b in ("shin", "foot") for s in "LR"]
parts = {"head": [], "torso": [], "arms": [], "legs": []}
for f in FACES["body"]:
    ids = [i for i, _ in f]
    c, w = MAN[ids].mean(0), full[ids].mean(0)
    neck_line = 6.42 - 0.35 * np.clip(0.35 - c[2], -0.6, 0.6)
    if abs(c[0]) < 1.1 and c[1] > neck_line:
        parts["head"].append(f)
        if c[1] > neck_line + 0.22:
            continue
    parts["arms" if w[arm].sum() > 0.5 else "legs" if w[leg].sum() > 0.5 else "torso"].append(f)
parts["teeth"] = FACES["helper-upper-teeth"] + FACES["helper-lower-teeth"]
parts["tongue"] = FACES["helper-tongue"]
parts["lashes"] = [f for k in ("l-eyelashes-1", "r-eyelashes-1") for f in FACES[f"helper-{k}"]]
index = {k: triangles(f) for k, f in parts.items()}
source, coords = np.array(source), np.array(coords)

# ---- Moving parts of the face, and a closed hand.
MOVES = {
    "open": target("mouth-open"), "part": target("mouth-part-later"), "round": target("mouth-protusion"), "wide": target("mouth-retraction"),
    "smile": target("mouth-corner-puller"), "sad": target("mouth-depression"),
    "blink": target("eye-left-closure") + target("eye-right-closure"), "frown": target("eyebrows-left-down") + target("eyebrows-right-down"),
    "worry": target("eyebrows-left-inner-up") + target("eyebrows-right-inner-up"),
}

def spin(axis, angle):
    x, y, z = axis / np.linalg.norm(axis)
    c, s = np.cos(angle), np.sin(angle)
    return np.array([[c + x*x*(1-c), x*y*(1-c) - z*s, x*z*(1-c) + y*s], [y*x*(1-c) + z*s, c + y*y*(1-c), y*z*(1-c) - x*s], [z*x*(1-c) - y*s, z*y*(1-c) + x*s, c + z*z*(1-c)]])

def palm_of(side):
    """Which way the palm faces, and which way the fingers point."""
    at = MAN
    wrist, first, last = (joint(at, f"{b}.{side}") for b in ("wrist", "finger2-1", "finger5-1"))
    palm = np.cross(first - wrist, last - wrist) * (1 if side == "R" else -1)
    # Fingers already bend a little towards the palm, which settles which way it faces.
    straight, tip = joint(at, f"finger3-2.{side}") - joint(at, f"finger3-1.{side}"), joint(at, f"finger3-3.{side}", "tail") - joint(at, f"finger3-3.{side}")
    if (tip / np.linalg.norm(tip) - straight / np.linalg.norm(straight)) @ palm < 0:
        palm = -palm
    return palm / np.linalg.norm(palm), (joint(at, f"finger3-1.{side}") - wrist)

def grip(side):
    at, out, palm = MAN, np.zeros_like(MAN), palm_of(side)[0]
    for finger in range(1, 6):
        moved = np.eye(4)
        for k, angle in zip((1, 2, 3), (0.35, 0.35, 0.4) if finger == 1 else (1.0, 1.25, 0.8)):
            bone = f"finger{finger}-{k}.{side}"
            pivot, along = joint(at, bone), joint(at, bone, "tail") - joint(at, bone)
            turn = np.eye(4)
            turn[:3, :3] = spin(np.cross(along, palm), angle)
            turn[:3, 3] = pivot - turn[:3, :3] @ pivot
            moved = moved @ turn
            for i, w in WEIGHTS[bone]:
                out[i] += w * ((moved @ np.append(at[i], 1))[:3] - at[i])
    return out
MOVES |= {"gripL": grip("L"), "gripR": grip("R")}

# ---- Write it all down.
blob, sizes = bytearray(), {}
def keep(name, data, kind):
    while len(blob) % 4:
        blob.append(0)
    data = np.asarray(data)
    if kind.startswith("i") or kind.startswith("u"):
        data = np.round(data)
    data = data.astype(kind)
    sizes[name] = [len(blob), data.size, kind]
    blob.extend(data.tobytes())

keep("source", source, "uint16")
keep("uv", coords * 65535, "uint16")
keep("bones", order[source], "uint8")
quant = np.floor(best * 255).astype(int)
quant[:, 0] += 255 - quant.sum(1)
keep("weights", quant[source], "uint8")
for sex, grown in HAIR.items():
    keep(f"hair_{sex}", grown[source] * 255, "uint8")
for part, tri in index.items():
    keep(f"index_{part}", tri, "uint16")
for name, move in MOVES.items():
    ids = np.flatnonzero(np.abs(move[source]).max(1) > 0.0008)
    keep(f"at_{name}", ids, "uint16")
    keep(f"move_{name}", np.clip(move[source][ids] * 0.1 / SMALL, -32767, 32767), "int16")
people = {}
for name, at in SHAPES.items():
    floor = at[:BODY, 1].min()
    grounded = (at - [0, floor, 0]) * 0.1
    keep(f"shape_{name}", grounded[source] / METRES, "int16")
    balls = {s: np.array([grounded[i] for f in FACES[f"helper-{s}-eye"] for i, _ in f]) for s in "lr"}
    middle = (balls["l"].min(0) + balls["l"].max(0)) / 2
    people[name] = {
        "tall": round(float(grounded[:BODY, 1].max()), 4),
        "joints": {ours: [round(float(x), 4) for x in joint(grounded, theirs)] for ours, (theirs, _) in BONES.items()},
        "eye": [round(float(x), 4) for x in middle], "ball": round(float((balls["l"][:, 1].max() - balls["l"][:, 1].min()) / 2), 4),
        "marks": {k: [round(float(x), 4) for x in corner(grounded, like)] for k, like in {
            "mouth": (0, 7.26, 1.35), "lip": (0.24, 7.26, 1.1), "nose": (0, 7.55, 1.6), "nostril": (0.15, 7.56, 1.25), "brow": (0.3, 8.08, 1.2), "crown": (0, 8.75, 1.0), "forehead": (0, 8.28, 1.2),
            "chin": (0, 6.95, 1.2), "lobe": (0.78, 7.53, 0.3), "top": (0, 9.05, 0.2), "back": (0, 8.2, -0.95)}.items()},
        "tips": [[round(float(x), 4) for x in np.concatenate([joint(grounded, f"finger{n}-3.L", "tail"), joint(grounded, f"finger{n}-3.L", "tail") - joint(grounded, f"finger{n}-3.L")])] for n in range(1, 6)],
    }
TO.mkdir(parents=True, exist_ok=True)
(TO / "people.bin").write_bytes(blob)
(TO / "people.json").write_text(json.dumps({"metres": METRES, "small": SMALL, "names": NAMES, "parents": [BONES[n][1] for n in NAMES], "face": [0.63, 0.0, 0.37, 0.82], "palm": [round(float(x), 4) for x in palm_of("L")[0]], "fingers": [round(float(x), 4) for x in palm_of("L")[1] / np.linalg.norm(palm_of("L")[1])], "data": sizes, "people": people}, separators=(",", ":")))

# ---- Skin, as a picture that is multiplied by each person's own colour.
HEAD_BOX, WHOLE = (0.63, 0.0, 0.37, 0.82), (0.0, 0.0, 1.0, 1.0)  # the part of the picture that shows the face: left, bottom, width, height
def where(at, box):
    """Which point of the body each pixel of the picture shows."""
    out, seen = np.zeros((SIZE, SIZE, 3)), np.zeros((SIZE, SIZE), bool)
    for f in FACES["body"]:
        for tri in ([0, 1, 2], [0, 2, 3])[: len(f) - 2]:
            uv = (np.array([UV[f[k][1]] for k in tri]) - box[:2]) / box[2:] * [SIZE, -SIZE] + [0, SIZE]
            p = at[[f[k][0] for k in tri]]
            lo, hi = np.floor(uv.min(0)).astype(int) - 1, np.ceil(uv.max(0)).astype(int) + 2
            xs, yy = np.meshgrid(np.arange(max(lo[0], 0), min(hi[0], SIZE)), np.arange(max(lo[1], 0), min(hi[1], SIZE)))
            e1, e2 = uv[1] - uv[0], uv[2] - uv[0]
            area = e1[0] * e2[1] - e1[1] * e2[0]
            if abs(area) < 1e-9 or not xs.size:
                continue
            dx, dy = xs + 0.5 - uv[0][0], yy + 0.5 - uv[0][1]
            b, c = (dx * e2[1] - dy * e2[0]) / area, (e1[0] * dy - e1[1] * dx) / area
            soft = 1.2 / max(1, np.sqrt(abs(area)))
            hit = (b > -soft) & (c > -soft) & (b + c < 1 + soft)
            out[yy[hit], xs[hit]] = p[0] + b[hit][:, None] * (p[1] - p[0]) + c[hit][:, None] * (p[2] - p[0])
            seen[yy[hit], xs[hit]] = True
    return out, seen

rng = np.random.default_rng(3)
def cloud(cells):
    small = Image.fromarray((rng.random((cells, cells)) * 255).astype(np.uint8))
    return np.asarray(small.resize((SIZE, SIZE), Image.BICUBIC)).astype(float) / 255 - 0.5

def spot(cx, cy, wide, tall, power=2):
    return np.exp(-(np.abs((x - cx) / wide) ** power + np.abs((y - cy) / tall) ** power)) * face
def brows(woman, wild=False):
    """Hundreds of short hairs, drawn on a flat face and then wrapped onto the real one."""
    wide = 2000
    flat = Image.new("L", (wide, 800), 0)
    pen, roll = ImageDraw.Draw(flat), np.random.default_rng(8)
    for _ in range(520 if woman else 900):
        t = roll.random() ** 0.9
        bx, by = 0.12 + 0.42 * t, 8.085 + 0.085 * np.sin(np.pi * min(1, t * 0.86 + 0.06)) - 0.03 * t
        thick = (0.022 if woman else 0.04) * np.sin(np.pi * (0.2 + 0.78 * t)) * (1.35 if wild else 1)
        by += (roll.random() - 0.5) * 2 * thick
        lean, long = 1.15 - 1.0 * t + roll.normal(0, 0.16), (0.045 if woman else 0.055) * (0.7 + 0.5 * roll.random())
        tip = (bx + np.cos(lean) * long, by + np.sin(lean) * long * 0.8)
        pen.line([bx * wide, (8.4 - by) * wide, tip[0] * wide, (8.4 - tip[1]) * wide], fill=int(150 + 105 * roll.random()), width=3)
    flat = np.asarray(flat).astype(float) / 255
    flat = np.asarray(Image.fromarray((flat * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2))).astype(float) / 255
    px, py = np.clip((x * wide).astype(int), 0, wide - 1), np.clip(((8.4 - y) * wide).astype(int), 0, 799)
    return np.clip(flat[py, px] * 1.25, 0, 1) * face * (z > 0.6)

def paint(woman, old=False):
    c = np.ones((SIZE, SIZE, 3))
    def tint(mask, colour, much):
        nonlocal c
        c = c * (1 - (mask * much)[..., None]) + c * np.array(colour) * (mask * much)[..., None]
    calm = np.clip(np.abs(y - 6.42) / 0.3 - 0.35, 0, 1)  # nothing where the neck joins, so the join can't be seen
    c *= (1 + (0.06 * cloud(10) + 0.07 * cloud(60)) * calm)[..., None]
    tint(np.clip(cloud(14) * 2, 0, 1) * calm, (1.0, 0.9, 0.86), 0.3)
    tint(spot(0.42, 7.62, 0.2, 0.16), (1.02, 0.72, 0.66), 0.42)          # cheeks
    tint(spot(0, 7.58, 0.14, 0.12) * (z > 1.2), (1.0, 0.74, 0.68), 0.4)  # tip of the nose
    tint(spot(0.17, 7.55, 0.05, 0.08), (0.62, 0.42, 0.36), 0.5)          # beside the nostrils
    tint(spot(0.32, 7.96, 0.2, 0.12), (0.66, 0.5, 0.46), 0.55 if woman else 0.45)   # round the eyes
    tint(spot(0.31, 7.84, 0.13, 0.05), (0.72, 0.6, 0.6), 0.4)            # under the eyes
    tint(spot(0.3, 7.965, 0.17, 0.045, 4), (0.42, 0.26, 0.22), 0.55 if woman else 0.25)
    tint(np.clip((x - 0.7) / 0.08, 0, 1) * (y > 7.3) * (y < 8.3) * face, (1.0, 0.8, 0.75), 0.3)  # ears
    # Lips, with a dip in the middle of the upper one.
    t = np.clip(x / 0.25, 0, 1)
    top, low = 7.262 + 0.062 * (1 - t ** 2.4) - 0.014 * np.exp(-((x / 0.035) ** 2)), 7.262 - 0.082 * (1 - t ** 2.2)
    lips = np.clip((top - y) / 0.012 + 0.5, 0, 1) * np.clip((y - low) / 0.016 + 0.5, 0, 1) * (x < 0.252) * face
    tint(lips, (0.86, 0.36, 0.34) if woman else (0.74, 0.5, 0.48), 0.9)
    tint(lips * (0.5 + 0.5 * np.sin(place[..., 0] * 260 + cloud(60) * 8)), (0.8, 0.75, 0.75), 0.35)
    tint(np.exp(-((y - 7.262) / 0.007) ** 2) * (x < 0.25) * face, (0.35, 0.2, 0.2), 0.8)
    tint(np.exp(-((y - 6.9) / 0.14) ** 2) * np.clip((1.05 - z) / 0.2, 0, 1), (0.8, 0.74, 0.72), 0.4)  # under the jaw
    if not woman:
        jaw = np.clip((7.42 - y) / 0.2, 0, 1) * np.clip((y - 6.72) / 0.12, 0, 1) * (z > 0.35) * (y > 6.6) * (1 - lips)
        lip_top = spot(0, 7.4, 0.24, 0.05)
        tint(np.clip(jaw + lip_top, 0, 1) * (1 + 1.3 * cloud(SIZE // 3)), (0.55, 0.52, 0.52), 0.42)
    if old:
        for line, much in ((8.24, 0.5), (8.34, 0.45), (8.43, 0.3)):
            tint(np.exp(-((y - line - 0.02 * np.cos(x * 7) - 0.01 * np.sin(place[..., 0] * 23)) / 0.008) ** 2) * (x < 0.42) * face, (0.55, 0.45, 0.42), much)
        for k in range(4):
            tint(np.exp(-((y - 7.97 - (k - 1.5) * 0.045 - (x - 0.55) * (k - 1.5) * 0.35) / 0.006) ** 2) * (x > 0.52) * (x < 0.68) * face, (0.55, 0.45, 0.42), 0.4)
        tint(np.exp(-((x - 0.2 - (7.62 - y) * 0.42) / 0.014) ** 2) * (y < 7.62) * (y > 7.28) * face, (0.55, 0.42, 0.4), 0.55)
        tint(np.clip(cloud(130) * 6 - 1.9, 0, 1), (0.6, 0.46, 0.4), 0.5)
    tint(brows(woman, old), (0.62, 0.6, 0.58) if old else (0.1, 0.075, 0.07), 0.9)
    c[~seen] = c[seen].mean(0)
    return Image.fromarray((np.clip(c / 1.25, 0, 1) * 255).astype(np.uint8))
for part, box, SIZE in (("face", HEAD_BOX, 2048), ("body", WHOLE, 512)):
    place, seen = where(MAN, box)  # the same points in every shape, so the picture fits them all
    x, y, z = np.abs(place[..., 0]), place[..., 1], place[..., 2]
    face = (y > 6.6) & (z > 0.2)
    for name, woman, old in (("man", False, False), ("woman", True, False), ("old", False, True)):
        if part == "face" or name == "man":
            paint(woman, old).save(TO / f"{part}_{name}.jpg", quality=84)
print({f.name: f"{f.stat().st_size / 1024:.0f} KB" for f in sorted(TO.iterdir())}, len(source), "points", {k: len(v) // 3 for k, v in index.items()})
print({k: (v["tall"], v["joints"]["neck"], v["joints"]["head"], v["eye"], v["ball"]) for k, v in people.items()})
