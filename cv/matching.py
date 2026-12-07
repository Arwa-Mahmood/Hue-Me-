"""Product ΔE matching (US11 foundation, US12 concealer, US13 lipstick & blush).

Foundation / concealer: compare the user's skin LAB with every shade's LAB,
keep ΔE ≤ 3.0 (DR2) and rank ascending. If nothing is that close we still
return the nearest few, clearly flagged close_match = False, so the page is
never empty.

Lipstick / blush: these should suit the palette, not match the skin, so each
shade is compared with the user's seasonal wear colours and ranked by its
distance to the nearest one (US13: "ranked by suitability").

Pure functions: the database query lives in backend/analysis/store.py.
"""
try:
    from cv.color import delta_e, hex_to_lab
    from cv import explain, palettes
except ImportError:
    from color import delta_e, hex_to_lab
    import explain, palettes

CLOSE_MATCH = 3.0          # DR2
SKIN_CATEGORIES = {"foundation", "concealer"}
PALETTE_CATEGORIES = {"lipstick", "blush"}
CATEGORIES = SKIN_CATEGORIES | PALETTE_CATEGORIES
PALETTE_SUITS = 20.0       # ΔE to the nearest palette colour that still "suits"


def shade_lab(shade):
    """LAB from the row; older rows without LAB get it from the hex."""
    if shade.get("lab_l") is not None and shade.get("lab_a") is not None and shade.get("lab_b") is not None:
        return (float(shade["lab_l"]), float(shade["lab_a"]), float(shade["lab_b"]))
    return hex_to_lab(shade["shade_hex"])


def _usable(shades):
    """Skip shades whose colour can't be read, so one bad product can't break matching."""
    good = []
    for s in shades:
        try:
            shade_lab(s)
        except (ValueError, TypeError, AttributeError):
            continue
        good.append(s)
    return good


def match_score(de, scale=10.0):
    """0-100 score for the UI: ΔE 0 -> 100, ΔE 3 -> 70 (skin), ΔE 10+ -> 0."""
    return round(max(0.0, 100.0 - de * scale), 1)


def rank_skin_matches(skin_lab, shades, threshold=CLOSE_MATCH, limit=10, nearest=3,
                      user_undertone=None):
    scored = []
    for s in shades:
        de = delta_e(skin_lab, shade_lab(s))
        scored.append((de, s))
    scored.sort(key=lambda t: t[0])

    close = [(de, s) for de, s in scored if de <= threshold][:limit]
    picked = close if close else scored[:nearest]
    is_close = bool(close)

    results = []
    for rank, (de, s) in enumerate(picked, start=1):
        results.append({
            **s,
            "delta_e": round(de, 2),
            "match_score": match_score(de),
            "close_match": is_close,
            "rank": rank,
            "reason": explain.skin_match_reason(
                s.get("shade_name", "This shade"), de, is_close,
                s.get("undertone"), user_undertone),
        })
    return {"close_matches_found": is_close, "threshold": threshold, "results": results}


def rank_palette_matches(season, shades, limit=10, suits=PALETTE_SUITS):
    wear = [(c["name"], hex_to_lab(c["hex"])) for c in palettes.wear(season)]
    scored = []
    for s in shades:
        lab = shade_lab(s)
        de, name = min((delta_e(lab, plab), pname) for pname, plab in wear)
        scored.append((de, name, s))
    scored.sort(key=lambda t: t[0])

    suiting = [t for t in scored if t[0] <= suits][:limit]
    picked = suiting if suiting else scored[:3]
    results = []
    for rank, (de, name, s) in enumerate(picked, start=1):
        results.append({
            **s,
            "delta_e": round(de, 2),
            "nearest_palette_colour": name,
            "match_score": match_score(de, scale=100.0 / (suits * 2)),  # suits limit -> 50
            "close_match": bool(suiting),
            "rank": rank,
            "reason": explain.palette_match_reason(s.get("shade_name", "This shade"), name, season),
        })
    return {"close_matches_found": bool(suiting), "threshold": suits, "results": results}


def match_products(category, analysis, shades, limit=10, threshold=CLOSE_MATCH):
    """One entry point for the router."""
    cat = category.lower()
    if cat not in CATEGORIES:
        raise ValueError(f"category must be one of {', '.join(sorted(CATEGORIES))}")
    shades = _usable(shades)
    if cat in SKIN_CATEGORIES:
        out = rank_skin_matches(tuple(analysis["lab"]), shades, threshold, limit,
                                user_undertone=analysis.get("undertone"))
        out["method"] = "skin"
    else:
        out = rank_palette_matches(analysis["season"], shades, limit)
        out["method"] = "palette"
    out["category"] = cat
    return out


def match_all(analysis, shades, limit=10, threshold=CLOSE_MATCH):
    """All four categories from ONE list of shades (one database query)."""
    by_cat = {c: [] for c in CATEGORIES}
    for s in shades:
        cat = (s.get("category") or "").lower()
        if cat in by_cat:
            by_cat[cat].append(s)
    out = {}
    for cat in ("foundation", "concealer", "lipstick", "blush"):
        out[cat] = match_products(cat, analysis, by_cat[cat], limit=limit, threshold=threshold)
        if not by_cat[cat]:
            out[cat]["message"] = f"No {cat} products in the catalogue yet."
    return out
