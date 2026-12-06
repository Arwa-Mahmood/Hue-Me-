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
    """Per-colour reason (kept in the API for each item; the page shows palette_note once)."""
    text = f"{name} suits your {season} palette ({SEASON_TRAITS[season]}) and {undertone} undertone."
    if context:
        text += f" Shown as it works for a {context['label'].lower()}."
    return text


def palette_note(season, undertone):
    """One note for the whole 'wear' list."""
    return (f"All of these suit your {season} palette ({SEASON_TRAITS[season]}) and your "
            f"{undertone} undertone. They echo the warmth, depth and clarity of your own colouring, "
            f"so your skin looks even and bright next to them.")


_CONTEXT = {
    "winter": "richer, deeper shades come first; they hold up against grey light and heavy winter fabrics",
    "autumn": "warm, earthy mid-tones come first, in step with the season's colours",
    "spring": "fresh, clear and lighter shades come first, to match the brighter light",
    "summer": "the lightest, softest shades come first; they feel cooler and stay fresh in strong sun",
}


def context_note(context):
    if context is None:
        return "Your full palette, in no particular order. Choose a time and season to see it sorted for the occasion."
    when = "Right now it's" if context["source"] == "clock" else "For a"
    text = f"{when} {context['label'].lower()}: {_CONTEXT[context['weather']]}."
    if context["time_of_day"] == "night":
        text += " At night every shade is shown a step deeper and richer, since indoor light flattens pale colours."
    return text


def accent_note(context):
    if context["time_of_day"] == "night":
        return "Jewel tones for tonight: deep, saturated shades glow under evening and indoor light."
    extra = {
        "winter": "jewel tones that stay rich in low winter light",
        "autumn": "earthy spice and berry shades for autumn",
        "spring": "fresh, clear brights for spring",
        "summer": "light, airy shades that stay comfortable in the heat",
    }[context["weather"]]
    return f"Extra shades for a {context['label'].lower()}: {extra}."


_AVOID = {
    "too_warm":  "too warm for your {season} palette, which flatters cooler shades; they can make skin look sallow.",
    "too_cool":  "too cool for your {season} palette, which flatters warmer shades; they can make skin look grey.",
    "too_dark":  "heavier than your {season} colouring and can overpower your features.",
    "too_bright": "louder than your {season} palette and can pull attention away from your face.",
    "too_muted": "too dusty next to your clear {season} colouring and can make you look tired.",
    "too_stark": "too stark against your {season} warmth; a softer off-white flatters more.",
}

AVOID_KEYS = tuple(_AVOID)


def _join(names):
    return names[0] if len(names) == 1 else ", ".join(names[:-1]) + " and " + names[-1]


def avoid_reason(name, why, season):
    return f"{name} is " + _AVOID[why].format(season=season).replace("they can", "it can")


def avoid_notes(avoid, season):
    """One sentence per reason, grouping the colours: 'Orange, Camel and Mustard are too warm...'"""
    groups = {}
    for c in avoid:
        groups.setdefault(c["why"], []).append(c["name"])
    notes = []
    for why, names in groups.items():
        verb = "is" if len(names) == 1 else "are"
        text = _AVOID[why].format(season=season)
        if len(names) == 1:
            text = text.replace("they can", "it can")
        notes.append(f"{_join(names)} {verb} {text}")
    return notes


def accent_reason(name, kind, context):
    if kind == "jewel":
        return f"{name} is a jewel tone for a {context['label'].lower()}."
    return f"{name} is an extra shade for a {context['label'].lower()}."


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
