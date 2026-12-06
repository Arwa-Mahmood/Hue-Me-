"""Time / season logic (Sprint 2).

Two inputs:
  time of day  -> day / night       (night: 18:00-05:59)
  time of year -> spring / summer / autumn / winter
                  (Dec-Feb winter, Mar-May spring, Jun-Aug summer, Sep-Nov autumn;
                   flipped for the southern hemisphere)

"Right now" reads both from the user's device clock (the frontend sends hour + month).
Users can also choose any of the 8 combinations.

Each combination has its own STYLE: how much lighter/darker and more/less saturated the
palette is shown, and the look the palette is SORTED towards (target lightness, target
saturation and warm/cool hue family). So every combination gives a different order:

  winter -> deep, rich, cool jewel-like shades first
  autumn -> warm, earthy, muted mid-tones first
  spring -> light, clear, fresh shades first
  summer -> lightest, softest, airy shades first
  night  -> everything a step deeper and more saturated, plus jewel tones

All rule based, so the same input always gives the same output.
"""
import math
from datetime import datetime
from zoneinfo import ZoneInfo

try:
    from cv.color import delta_e, hex_to_lab, lab_to_hex
except ImportError:          # running from inside cv/
    from color import delta_e, hex_to_lab, lab_to_hex

DEFAULT_TZ = "Asia/Karachi"   # our users are mainly in Pakistan / South Asia
TIMES = ("day", "night")
WEATHERS = ("spring", "summer", "autumn", "winter")

# dL: lightness change (LAB units, + = lighter). chroma: saturation factor.
# L / C: the look we sort towards, as a position WITHIN the user's own palette
#   (L 0 = your deepest shade, 1 = your lightest; C 0 = your softest, 1 = your most vivid),
#   so the order changes for every palette, soft or bold. hue: preferred hue family.
WEATHER_STYLE = {
    "winter": {"dL": -5, "chroma": 1.10, "L": 0.30, "C": 0.80, "hue": "cool"},
    "autumn": {"dL": -3, "chroma": 0.92, "L": 0.45, "C": 0.45, "hue": "warm"},
    "spring": {"dL": +4, "chroma": 1.08, "L": 0.70, "C": 0.85, "hue": "warm"},
    "summer": {"dL": +7, "chroma": 0.88, "L": 0.95, "C": 0.25, "hue": "cool"},
}
NIGHT_STYLE = {"dL": -6, "chroma": 1.08, "L": -0.30, "C": +0.25}

DAY_START, NIGHT_START = 6, 18


def time_of_day(hour):
    if not 0 <= hour <= 23:
        raise ValueError("hour must be 0-23")
    return "day" if DAY_START <= hour < NIGHT_START else "night"


def weather_season(month, hemisphere="north"):
    if not 1 <= month <= 12:
        raise ValueError("month must be 1-12")
    if hemisphere == "south":
        month = (month + 5) % 12 + 1
    if month in (12, 1, 2):
        return "winter"
    if month in (3, 4, 5):
        return "spring"
    if month in (6, 7, 8):
        return "summer"
    return "autumn"


def describe(hour=None, month=None, weather=None, time=None, hemisphere="north", tz=DEFAULT_TZ):
    """Context for a time + season. Anything not given comes from the clock (in tz)."""
    source = "chosen" if (weather and time) else "clock"
    if (time is None and hour is None) or (weather is None and month is None):
        now = datetime.now(ZoneInfo(tz))
        hour = now.hour if hour is None else hour
        month = now.month if month is None else month
    t = time or time_of_day(hour)
    w = weather or weather_season(month, hemisphere)
    if t not in TIMES:
        raise ValueError("time must be day or night")
    if w not in WEATHERS:
        raise ValueError("weather must be spring, summer, autumn or winter")
    style = dict(WEATHER_STYLE[w])
    if t == "night":
        style = {
            "dL": style["dL"] + NIGHT_STYLE["dL"],
            "chroma": style["chroma"] * NIGHT_STYLE["chroma"],
            "L": max(0.0, style["L"] + NIGHT_STYLE["L"]),
            "C": min(1.0, style["C"] + NIGHT_STYLE["C"]),
            "hue": style["hue"],
        }
    return {
        "time_of_day": t,
        "weather": w,
        "hour": hour,
        "month": month,
        "source": source,                         # "clock" (right now) or "chosen"
        "key": f"{w}-{t}",                        # e.g. "winter-night"
        "label": f"{w.capitalize()} {t}",         # e.g. "Winter night"
        "style": {k: (round(v, 2) if isinstance(v, float) else v) for k, v in style.items()},
    }


def _lch(hex_code):
    L, a, b = hex_to_lab(hex_code)
    return L, math.hypot(a, b), math.degrees(math.atan2(b, a)) % 360


def hue_family(hex_code):
    L, C, h = _lch(hex_code)
    if C < 8:
        return "neutral"
    return "warm" if (h < 100 or h >= 340) else "cool"


def adjust_colour(hex_code, style):
    """Show a palette colour lighter/darker and more/less saturated for the context."""
    L, a, b = hex_to_lab(hex_code)
    C = math.hypot(a, b)
    if C < 5:                      # black, white, greys stay as they are
        return hex_code.upper()
    h = math.atan2(b, a)
    target_L = L + style["dL"]
    # never push past the colour's own lightness into near-black / near-white
    L = max(min(L, 8.0), target_L) if style["dL"] < 0 else min(max(L, 95.0), target_L)
    C *= style["chroma"]
    # Screens can't show every LAB colour: pull saturation back until it fits in sRGB
    for _ in range(20):
        target = (L, C * math.cos(h), C * math.sin(h))
        out = lab_to_hex(target)
        if delta_e(target, hex_to_lab(out)) <= 1.5:
            break
        C *= 0.93
    return out


def palette_stats(hexes):
    """Lightness and saturation range of a palette (saturation from its non-neutral colours)."""
    lch = [_lch(h) for h in hexes]
    Ls = [l for l, _, _ in lch]
    Cs = [c for _, c, _ in lch if c >= 8] or [0.0, 1.0]
    return {"L": (min(Ls), max(Ls)), "C": (min(Cs), max(Cs))}


def _pos(v, lo_hi):
    lo, hi = lo_hi
    return 0.5 if hi - lo < 1e-6 else min(1.0, max(0.0, (v - lo) / (hi - lo)))


def context_fit(hex_code, style, stats):
    """Higher = better fit. Closeness to the target lightness and saturation (relative to the
    palette), plus a small bonus for the season's hue family. Black/white/grey are judged on
    lightness only, with a small penalty, so they don't jump to the top of colourful moods."""
    L, C, _ = _lch(hex_code)
    dl = (_pos(L, stats["L"]) - style["L"]) / 0.25
    fam = hue_family(hex_code)
    if fam == "neutral":
        return -(dl ** 2) - 0.8
    dc = (_pos(C, stats["C"]) - style["C"]) / 0.30
    return -(dl ** 2 + dc ** 2) + (0.4 if fam == style["hue"] else 0.0)
