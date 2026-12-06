"""'Why this?' explanations (Sprint 2).

Every recommendation the backend returns carries a short plain-English reason.
Templates only: the SRS rules out LLM text generation, and fixed templates
keep the wording honest (DR3: no misleading claims, DR4: styling tool only).
"""
try:
    from cv.color import hue_angle
    from cv.palettes import SEASON_TRAITS
except ImportError:
    from color import hue_angle
    from palettes import SEASON_TRAITS


def _a(word):
    return f"an {word}" if word[0] in "aeiou" else f"a {word}"


def season_summary(analysis):
    """FR8: explain how the season was derived."""
    u, d, s = analysis["undertone"], analysis["depth"], analysis["season"]
    h = round(hue_angle(analysis["lab"]))
    text = (f"Your skin's hue angle is {h}°, which reads as {_a(u)} undertone, and its "
            f"ITA° of {analysis['ita']} puts it in the {d} range. "
            f"{u.capitalize()} + {d} maps to the {s} palette ({SEASON_TRAITS[s]}).")
    if analysis.get("corrected"):
        text = (f"We detected {_a(analysis['detected_undertone'])} undertone and {analysis['detected_depth']} "
                f"depth ({analysis['detected_season']}), but you adjusted this to "
                f"{u} and {d}, so your palette is now {s} ({SEASON_TRAITS[s]}).")
    return text


def wear_reason(name, season, undertone, context=None):
    text = f"{name} suits your {season} palette ({SEASON_TRAITS[season]}) and {undertone} undertone."
    if context:
        if context["mood"] == "deeper":
            text += f" Shown a shade deeper and richer for a {context['label'].lower()}."
        elif context["mood"] == "lighter":
            text += f" Shown a touch lighter so it feels fresh on a {context['label'].lower()}."
    return text


_AVOID = {
    "too_warm":  "{name} is too warm for your {season} palette, which flatters cooler shades; it can make skin look sallow.",
    "too_cool":  "{name} is too cool for your {season} palette, which flatters warmer shades; it can make skin look grey.",
    "too_dark":  "{name} is heavier than your {season} colouring and can overpower your features.",
    "too_bright": "{name} is louder than your {season} palette and can draw attention away from your face.",
    "too_muted": "{name} is too dusty next to your clear {season} colouring and can make you look tired.",
    "too_stark": "Stark {name} clashes with your {season} warmth; a softer off-white flatters more.",
}

AVOID_KEYS = tuple(_AVOID)


def avoid_reason(name, why, season):
    return _AVOID[why].format(name=name, season=season)


def accent_reason(name, kind, context):
    if kind == "jewel":
        return (f"{name} is a jewel tone added for a {context['label'].lower()}: deep, saturated "
                f"shades keep their richness in low and indoor light.")
    return (f"{name} is a light, fresh accent for a {context['label'].lower()}: airy shades "
            f"stay bright and comfortable in strong sun.")


def context_note(context):
    if context["mood"] == "deeper":
        return (f"It's a {context['label'].lower()}, so we've deepened your palette and added "
                f"jewel tones.")
    if context["mood"] == "lighter":
        return (f"It's a {context['label'].lower()}, so we've lightened your palette and added "
                f"fresh, airy accents.")
    return f"Your core palette works as it is for a {context['label'].lower()}."


def skin_match_reason(shade_name, de, close, shade_undertone=None, user_undertone=None):
    if close:
        text = f"{shade_name} is a close match to your skin tone (ΔE {de:.1f}, within the 3.0 limit)."
    else:
        text = (f"{shade_name} is the nearest shade we have (ΔE {de:.1f}), but it is above the 3.0 "
                f"close-match limit, so swatch it before buying.")
    if shade_undertone and user_undertone and shade_undertone.lower() == user_undertone:
        text += f" Its {user_undertone} undertone matches yours."
    return text


def palette_match_reason(shade_name, palette_colour, season):
    return (f"{shade_name} sits close to {palette_colour} in your {season} palette "
            f"({SEASON_TRAITS[season]}).")
