"""Puts it all together: analysis + time/season -> wear / avoid / accent colours
(FR10, US9, time/season logic) with 'Why this?' text.

Each colour still carries its own `reason` (the backlog asks for a reason per
recommendation), and each section also has ONE general note for the page to show.
"""
try:
    from cv import context as ctx_mod, explain, palettes
except ImportError:
    import context as ctx_mod, explain, palettes

TOP_PICKS = 4


def wear_view(analysis, ctx=None):
    """Wear list + accents for one context. ctx=None -> the general palette."""
    season, undertone = analysis["season"], analysis["undertone"]
    base = palettes.wear(season)
    stats = ctx_mod.palette_stats([c["hex"] for c in base])
    wear = []
    for c in base:
        wear.append({
            "name": c["name"],
            "base_hex": c["hex"],
            "hex": ctx_mod.adjust_colour(c["hex"], ctx["style"]) if ctx else c["hex"],
            "reason": explain.wear_reason(c["name"], season, undertone, ctx),
            "_fit": ctx_mod.context_fit(c["hex"], ctx["style"], stats) if ctx else 0,
        })
    if ctx:
        wear.sort(key=lambda c: -c["_fit"])
    for i, c in enumerate(wear):
        del c["_fit"]
        c["top_pick"] = bool(ctx) and i < TOP_PICKS

    accents, accent_note = [], None
    if ctx:
        temp = palettes.temperature(season, undertone)
        night = ctx["time_of_day"] == "night"
        group = palettes.JEWEL if night else palettes.DAY_ACCENTS[ctx["weather"]]
        kind = "jewel" if (night or ctx["weather"] == "winter") else "seasonal"
        accents = [{"name": n, "hex": h, "kind": kind,
                    "reason": explain.accent_reason(n, kind, ctx)} for n, h in group[temp]]
        accent_note = explain.accent_note(ctx)

    return {
        "context": ctx,
        "context_note": explain.context_note(ctx),
        "wear": wear,
        "accents": accents,
        "accent_note": accent_note,
    }


def _shared(analysis):
    season = analysis["season"]
    avoid = palettes.avoid(season)
    return {
        "season": season,
        "undertone": analysis["undertone"],
        "depth": analysis["depth"],
        "summary": explain.season_summary(analysis),
        "wear_note": explain.palette_note(season, analysis["undertone"]),
        "avoid": [{"name": c["name"], "hex": c["hex"],
                   "reason": explain.avoid_reason(c["name"], c["why"], season)} for c in avoid],
        "avoid_notes": explain.avoid_notes(avoid, season),
    }


def build_recommendations(analysis, hour=None, month=None, weather=None, time=None,
                          hemisphere="north", tz=ctx_mod.DEFAULT_TZ):
    """One context: right now (from hour/month) or a chosen time + weather."""
    ctx = ctx_mod.describe(hour, month, weather, time, hemisphere, tz)
    return {**_shared(analysis), **wear_view(analysis, ctx)}


def build_all(analysis, hour=None, month=None, hemisphere="north", tz=ctx_mod.DEFAULT_TZ):
    """Everything the page needs in ONE response, so switching views is instant:
    the general palette, right now, and all 8 day/night x season combinations."""
    options = {}
    for w in ctx_mod.WEATHERS:
        for t in ctx_mod.TIMES:
            ctx = ctx_mod.describe(weather=w, time=t, hemisphere=hemisphere, tz=tz)
            options[ctx["key"]] = wear_view(analysis, ctx)
    return {
        **_shared(analysis),
        "palette": wear_view(analysis, None),
        "now": wear_view(analysis, ctx_mod.describe(hour, month, hemisphere=hemisphere, tz=tz)),
        "options": options,
    }
