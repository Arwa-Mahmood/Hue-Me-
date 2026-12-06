"""Time / season logic (Sprint 2, NEW).

Takes the user's local time of day (day / evening / night) and the weather
season (winter / summer / mild) and turns them into a single "depth shift":

    shift > 0  -> deeper, richer colours (evening, night, winter)
    shift < 0  -> lighter, airier colours (summer days)

e.g. a winter evening has shift 1.0: the palette is deepened and jewel tones
are added. A summer day has shift -0.6: lighter shades and fresh accents.

All rule based (no AI), so the same input always gives the same output.
"""
import math
from datetime import datetime
from zoneinfo import ZoneInfo

try:
    from cv.color import delta_e, hex_to_lab, lab_to_hex
except ImportError:          # running from inside cv/
    from color import delta_e, hex_to_lab, lab_to_hex

DEFAULT_TZ = "Asia/Karachi"   # our users are mainly in Pakistan / South Asia

TIME_SHIFT = {"day": 0.0, "evening": 0.5, "night": 1.0}
WEATHER_SHIFT = {"summer": -0.6, "mild": 0.0, "winter": 0.6}

# How strongly a shift of 1.0 moves a colour
L_STEP = 8         # LAB lightness units
CHROMA_STEP = 0.10 # +10% saturation at full "deep" shift

JEWEL_FROM = 0.5   # shift at which jewel tones are added
FRESH_FROM = -0.4  # shift at which fresh summer accents are added


def time_of_day(hour):
    """day 07:00-16:59, evening 17:00-20:59, night 21:00-06:59."""
    if not 0 <= hour <= 23:
        raise ValueError("hour must be 0-23")
    if 7 <= hour < 17:
        return "day"
    if 17 <= hour < 21:
        return "evening"
    return "night"


def weather_season(month, hemisphere="north"):
    """Pakistan-style seasons: winter Nov-Feb, summer Apr-Sep, mild Mar & Oct.
    Southern hemisphere is flipped by six months."""
    if not 1 <= month <= 12:
        raise ValueError("month must be 1-12")
    if hemisphere == "south":
        month = (month + 5) % 12 + 1
    if month in (11, 12, 1, 2):
        return "winter"
    if 4 <= month <= 9:
        return "summer"
    return "mild"


def describe(hour=None, month=None, weather=None, hemisphere="north", tz=DEFAULT_TZ):
    """Build the context dict. Missing hour/month fall back to 'now' in tz."""
    if hour is None or month is None:
        now = datetime.now(ZoneInfo(tz))
        hour = now.hour if hour is None else hour
        month = now.month if month is None else month
    tod = time_of_day(hour)
    w = weather or weather_season(month, hemisphere)
    if w not in WEATHER_SHIFT:
        raise ValueError("weather must be winter, summer or mild")
    shift = max(-1.0, min(1.0, TIME_SHIFT[tod] + WEATHER_SHIFT[w]))
    label_season = {"winter": "Winter", "summer": "Summer", "mild": "Mild"}[w]
    return {
        "hour": hour,
        "month": month,
        "time_of_day": tod,
        "weather": w,
        "shift": round(shift, 2),
        "label": f"{label_season} {tod}",          # e.g. "Winter evening"
        "mood": "deeper" if shift >= JEWEL_FROM else "lighter" if shift <= FRESH_FROM else "core",
    }


def adjust_colour(hex_code, shift):
    """Move a colour deeper/richer (shift > 0) or lighter/softer (shift < 0)."""
    if shift == 0:
        return hex_code.upper()
    L, a, b = hex_to_lab(hex_code)
    C = math.hypot(a, b)
    if C < 5:                      # black, white, greys: neutrals stay as they are
        return hex_code.upper()
    h = math.atan2(b, a)
    target_L = L - L_STEP * shift
    # never push past the colour's own lightness into near-black / near-white
    L = max(min(L, 8.0), target_L) if shift > 0 else min(max(L, 95.0), target_L)
    factor = 1 + CHROMA_STEP * shift if shift > 0 else 1 + (CHROMA_STEP * 0.7) * shift
    C *= factor
    # Screens can't show every LAB colour: pull saturation back until the
    # colour fits in sRGB, so the hue doesn't get distorted by clipping.
    for _ in range(20):
        target = (L, C * math.cos(h), C * math.sin(h))
        out = lab_to_hex(target)
        if delta_e(target, hex_to_lab(out)) <= 1.5:
            break
        C *= 0.93
    return out


def context_fit(hex_code, shift):
    """Score for ordering the palette: deep + rich colours first when shift > 0,
    light + soft first when shift < 0. 0 when shift is 0 (keep palette order)."""
    L, a, b = hex_to_lab(hex_code)
    C = math.hypot(a, b)
    return shift * ((50 - L) / 50 + C / 100)
