"""Puts it all together: analysis + time/season context -> wear / avoid /
accent colours, each with a 'Why this?' reason (FR10, US9, Time/Season logic)."""
try:
    from cv import context as ctx_mod, explain, palettes
except ImportError:
    import context as ctx_mod, explain, palettes


def build_recommendations(analysis, hour=None, month=None, weather=None,
                          hemisphere="north", tz=ctx_mod.DEFAULT_TZ):
    season, undertone = analysis["season"], analysis["undertone"]
    ctx = ctx_mod.describe(hour, month, weather, hemisphere, tz)
    shift = ctx["shift"]

    wear = []
    for c in palettes.wear(season):
        wear.append({
            "name": c["name"],
            "base_hex": c["hex"],
            "hex": ctx_mod.adjust_colour(c["hex"], shift),
            "reason": explain.wear_reason(c["name"], season, undertone, ctx),
            "_fit": ctx_mod.context_fit(c["hex"], shift),
        })
    wear.sort(key=lambda c: -c["_fit"])          # stable: shift 0 keeps palette order
    for c in wear:
        del c["_fit"]

    avoid = [{"name": c["name"], "hex": c["hex"],
              "reason": explain.avoid_reason(c["name"], c["why"], season)}
             for c in palettes.avoid(season)]

    temp = palettes.temperature(season, undertone)
    accents = []
    if ctx["mood"] == "deeper":
        accents = [{"name": n, "hex": h, "kind": "jewel",
                    "reason": explain.accent_reason(n, "jewel", ctx)} for n, h in palettes.JEWEL[temp]]
    elif ctx["mood"] == "lighter":
        accents = [{"name": n, "hex": h, "kind": "fresh",
                    "reason": explain.accent_reason(n, "fresh", ctx)} for n, h in palettes.FRESH[temp]]

    return {
        "season": season,
        "undertone": undertone,
        "depth": analysis["depth"],
        "summary": explain.season_summary(analysis),
        "context": ctx,
        "context_note": explain.context_note(ctx),
        "wear": wear,
        "avoid": avoid,
        "accents": accents,
    }
