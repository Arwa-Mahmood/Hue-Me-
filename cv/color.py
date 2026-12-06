import math
# ---------- shared constants ----------
UNDERTONES = ("warm", "cool", "neutral", "olive")
DEPTHS = ("light", "tan", "deep")

# ---------- hex -> RGB -> LAB ----------
def hex_to_rgb(hex_code):
    h = hex_code.strip().lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    if len(h) != 6:
        raise ValueError("Invalid hex code")
    try:
        return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
    except ValueError:
        raise ValueError("Invalid hex code")

def rgb_to_lab(r, g, b):
    def lin(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    R, G, B = lin(r), lin(g), lin(b)
    X = (0.4124564*R + 0.3575761*G + 0.1804375*B) / 0.95047
    Y = (0.2126729*R + 0.7151522*G + 0.0721750*B)
    Z = (0.0193339*R + 0.1191920*G + 0.9503041*B) / 1.08883
    def f(t):
        return t ** (1/3) if t > 0.008856 else 7.787 * t + 16/116
    fx, fy, fz = f(X), f(Y), f(Z)
    return (116*fy - 16, 500*(fx - fy), 200*(fy - fz))

def hex_to_lab(hex_code):
    return rgb_to_lab(*hex_to_rgb(hex_code))

# ---------- Sprint 2: LAB -> RGB -> hex (needed for photo + time/season shifts) ----------
def lab_to_rgb(lab):
    """Exact inverse of rgb_to_lab (same D65 white). Out-of-gamut values are clipped."""
    L, a, b = lab
    fy = (L + 16) / 116
    fx = fy + a / 500
    fz = fy - b / 200
    def finv(t):
        t3 = t ** 3
        return t3 if t3 > 0.008856 else (t - 16/116) / 7.787
    X, Y, Z = finv(fx) * 0.95047, finv(fy), finv(fz) * 1.08883
    R = 3.2404542*X - 1.5371385*Y - 0.4985314*Z
    G = -0.9692660*X + 1.8760108*Y + 0.0415560*Z
    B = 0.0556434*X - 0.2040259*Y + 1.0572252*Z
    def gamma(c):
        c = 12.92 * c if c <= 0.0031308 else 1.055 * (max(c, 0) ** (1/2.4)) - 0.055
        return int(round(min(1.0, max(0.0, c)) * 255))
    return gamma(R), gamma(G), gamma(B)

def rgb_to_hex(r, g, b):
    return "#{:02X}{:02X}{:02X}".format(int(r), int(g), int(b))

def lab_to_hex(lab):
    return rgb_to_hex(*lab_to_rgb(lab))

# ---------- ITA and depth ----------
def calculate_ita(lab):
    L, a, b = lab
    return math.degrees(math.atan2(L - 50, b))

def depth_from_ita(ita):
    if ita > 28:
        return "light"
    if ita > 10:
        return "tan"
    return "deep"

# ---------- undertone ----------
# Starting thresholds on the hue angle. TUNE THESE with real skin hex values.
COOL_MAX = 45
NEUTRAL_MAX = 55
WARM_MAX = 65

def hue_angle(lab):
    _, a, b = lab
    return math.degrees(math.atan2(b, a))

def classify_undertone(lab):
    h = hue_angle(lab)
    if h < COOL_MAX:
        return "cool"
    if h < NEUTRAL_MAX:
        return "neutral"
    if h < WARM_MAX:
        return "warm"
    return "olive"

# ---------- season ----------
SEASON_TABLE = {
    ("warm", "light"): "Spring",
    ("warm", "tan"): "Autumn",
    ("warm", "deep"): "Autumn",
    ("cool", "light"): "Summer",
    ("cool", "tan"): "Winter",
    ("cool", "deep"): "Winter",
    ("neutral", "light"): "Summer",
    ("neutral", "tan"): "Autumn",
    ("neutral", "deep"): "Winter",
    ("olive", "light"): "Autumn",
    ("olive", "tan"): "Autumn",
    ("olive", "deep"): "Winter",
}

def map_season(undertone, depth):
    return SEASON_TABLE[(undertone, depth)]

# ---------- confidence ----------
def confidence(lab):
    h = hue_angle(lab)
    d = min(abs(h - t) for t in (COOL_MAX, NEUTRAL_MAX, WARM_MAX))
    return round(min(1.0, 0.5 + d / 10), 2)

# ---------- one function for everyone ----------
def analyse_lab(lab):
    """Shared brain: LAB -> analysis dict. Used by analyse_hex and photo.py."""
    lab = tuple(lab)
    ita = calculate_ita(lab)
    depth = depth_from_ita(ita)
    undertone = classify_undertone(lab)
    season = map_season(undertone, depth)
    return {
        "lab": [round(x, 2) for x in lab],
        "ita": round(ita, 1),
        "depth": depth,
        "undertone": undertone,
        "season": season,
        "confidence": confidence(lab),
        "skin_hex": lab_to_hex(lab),
        "hue_angle": round(hue_angle(lab), 2),
        "corrected": False,
        "detected_undertone": undertone,
        "detected_depth": depth,
        "detected_season": season,
        "summary": f"{season} palette - {undertone} undertone, {depth} depth.",
    }


def analyse_hex(hex_code):
    full = analyse_lab(hex_to_lab(hex_code))
    return {k: full[k] for k in ("lab", "ita", "depth", "undertone", "season", "confidence")}


# ----------sprint 2 - Manual tone correction  ----------
def correct_analysis(base, undertone=None, depth=None, reset=False):
    """Apply the user's undertone and/or depth override, recalculating the season.
    Keeps what was detected so the UI can show both. reset=True restores the
    originally detected values."""
    if undertone is not None and undertone not in UNDERTONES:
        raise ValueError(f"undertone must be one of {', '.join(UNDERTONES)}")
    if depth is not None and depth not in DEPTHS:
        raise ValueError(f"depth must be one of {', '.join(DEPTHS)}")

    detected_u = base.get("detected_undertone", base["undertone"])
    detected_d = base.get("detected_depth", base["depth"])
    detected_s = base.get("detected_season", base["season"])

    if reset:
        new_u, new_d = detected_u, detected_d
    else:
        new_u = undertone or base["undertone"]
        new_d = depth or base["depth"]

    return {
        **base,
        "undertone": new_u,
        "depth": new_d,
        "season": map_season(new_u, new_d),
        "corrected": new_u != detected_u or new_d != detected_d,
        "detected_undertone": detected_u,
        "detected_depth": detected_d,
        "detected_season": detected_s,
    }
# ---------- Sprint 2: product matching ----------
def delta_e(lab1, lab2):
    """CIE76 ΔE: straight-line distance in LAB. DR2 close match = ΔE ≤ 3.0."""
    return math.sqrt(sum((x - y) ** 2 for x, y in zip(lab1, lab2)))