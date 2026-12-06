"""Seasonal wear / avoid colours (FR10, US9) plus jewel and fresh accents
used by the time/season logic. Every colour has a text name AND a hex code
so the frontend can show text labels next to swatches (accessibility).

Avoid colours carry a `why` key that explain.py turns into a sentence.
"""

SEASON_TRAITS = {
    "Spring": "warm, clear and light",
    "Summer": "cool, soft and light",
    "Autumn": "warm, muted and rich",
    "Winter": "cool, clear and high-contrast",
}

# Warm-based palettes vs cool-based palettes
SEASON_TEMPERATURE = {"Spring": "warm", "Autumn": "warm", "Summer": "cool", "Winter": "cool"}

WEAR = {
    "Spring": [
        ("Coral", "#FF7F50"), ("Peach", "#FFCBA4"), ("Warm Ivory", "#FFF4E0"),
        ("Golden Yellow", "#FFC72C"), ("Turquoise", "#30D5C8"), ("Light Camel", "#D8B48A"),
        ("Apple Green", "#8DB600"), ("Salmon Pink", "#FA8072"), ("Poppy Red", "#E35335"),
        ("Golden Brown", "#996515"),
    ],
    "Summer": [
        ("Powder Blue", "#B0E0E6"), ("Lavender", "#B57EDC"), ("Rose Quartz", "#F7CAC9"),
        ("Soft Navy", "#3B4A6B"), ("Slate Blue", "#6A7BA2"), ("Raspberry", "#B3446C"),
        ("Mauve", "#B784A7"), ("Cool Sage", "#9CAF9F"), ("Soft White", "#F5F5F0"),
        ("Cool Grey", "#8C92AC"),
    ],
    "Autumn": [
        ("Rust", "#B7410E"), ("Olive Green", "#708238"), ("Mustard", "#E1AD01"),
        ("Terracotta", "#E2725B"), ("Camel", "#C19A6B"), ("Chocolate Brown", "#5C3317"),
        ("Teal", "#008080"), ("Burnt Orange", "#CC5500"), ("Forest Green", "#2E5E3E"),
        ("Brick Red", "#9C3D2E"),
    ],
    "Winter": [
        ("True Red", "#BF0A30"), ("Emerald", "#50C878"), ("Royal Blue", "#4169E1"),
        ("Magenta", "#CA1F7B"), ("Black", "#000000"), ("Pure White", "#FFFFFF"),
        ("Navy Blue", "#000080"), ("Icy Pink", "#F8D7E3"), ("Burgundy", "#800020"),
        ("Charcoal", "#36454F"),
    ],
}

# (name, hex, why)
AVOID = {
    "Spring": [
        ("Black", "#000000", "too_dark"), ("Burgundy", "#800020", "too_dark"),
        ("Icy Grey", "#D6DCE4", "too_cool"), ("Dusty Mauve", "#A87C8F", "too_muted"),
        ("Charcoal", "#36454F", "too_dark"), ("Silver", "#C0C0C0", "too_cool"),
    ],
    "Summer": [
        ("Orange", "#FF8C00", "too_warm"), ("Mustard", "#E1AD01", "too_warm"),
        ("Black", "#000000", "too_dark"), ("Rust", "#B7410E", "too_warm"),
        ("Neon Lime", "#CCFF00", "too_bright"), ("Camel", "#C19A6B", "too_warm"),
    ],
    "Autumn": [
        ("Icy Pink", "#F8D7E3", "too_cool"), ("Fuchsia", "#FF00FF", "too_bright"),
        ("Pure White", "#FFFFFF", "too_stark"), ("Silver Grey", "#C0C0C0", "too_cool"),
        ("Electric Blue", "#7DF9FF", "too_bright"), ("Black", "#000000", "too_dark"),
    ],
    "Winter": [
        ("Orange", "#FF8C00", "too_warm"), ("Camel", "#C19A6B", "too_warm"),
        ("Mustard", "#E1AD01", "too_warm"), ("Peach", "#FFCBA4", "too_warm"),
        ("Olive Green", "#708238", "too_warm"), ("Dusty Beige", "#D2B48C", "too_muted"),
    ],
}

# Jewel tones: added at night (and on winter days)
JEWEL = {
    "cool": [("Sapphire", "#0F52BA"), ("Amethyst", "#9966CC"), ("Ruby", "#9B111E"),
             ("Deep Emerald", "#046307")],
    "warm": [("Garnet", "#733635"), ("Deep Teal", "#014D4E"), ("Topaz", "#D4A017"),
             ("Emerald", "#50C878")],
}

# Extra shades for daytime in each time of year, by warm/cool palette
DAY_ACCENTS = {
    "winter": JEWEL,
    "autumn": {
        "warm": [("Paprika", "#B33D26"), ("Moss", "#8A9A5B"), ("Cinnamon", "#D2691E"), ("Plum", "#8E4585")],
        "cool": [("Plum", "#8E4585"), ("Spruce", "#2C5545"), ("Wine", "#722F37"), ("Slate", "#6A7BA2")],
    },
    "spring": {
        "warm": [("Coral Pink", "#F88379"), ("Daffodil", "#FFE135"), ("Leaf Green", "#5CA904"), ("Light Aqua", "#8CE0D4")],
        "cool": [("Lilac", "#C8A2C8"), ("Cool Mint", "#AAF0D1"), ("Sky Blue", "#87CEEB"), ("Peony Pink", "#F5B7C6")],
    },
    "summer": {
        "warm": [("Coral Pink", "#F88379"), ("Light Aqua", "#8CE0D4"), ("Mango", "#FFC324")],
        "cool": [("Ice Blue", "#A5F2F3"), ("Cool Mint", "#AAF0D1"), ("Lilac", "#C8A2C8")],
    },
}


def wear(season):
    return [{"name": n, "hex": h} for n, h in WEAR[season]]


def avoid(season):
    return [{"name": n, "hex": h, "why": w} for n, h, w in AVOID[season]]


def temperature(season, undertone=None):
    """Which accent family to use. Olive reads warm; neutral follows the season."""
    if undertone in ("warm", "olive"):
        return "warm"
    if undertone == "cool":
        return "cool"
    return SEASON_TEMPERATURE[season]
