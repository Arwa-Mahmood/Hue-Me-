"""Glasses frame recommendations (FR11).

Face shape comes from the same MediaPipe landmarks as the skin analysis
(no extra model), or the user picks it by hand. Frame SHAPES follow the
face shape (contrast the face: angular frames for soft faces, soft frames
for angular faces). Frame COLOURS follow the seasonal palette.

Starting thresholds: like the undertone angles, tune these with real selfies.
"""
import math

try:
    from cv.palettes import SEASON_TRAITS
except ImportError:
    from palettes import SEASON_TRAITS

FACE_SHAPES = ("oval", "round", "square", "heart", "oblong", "diamond")

# Face-mesh landmark pairs used for the measurements
TOP, CHIN = 10, 152                 # top of forehead, bottom of chin
CHEEK_L, CHEEK_R = 234, 454         # widest point at the cheekbones
FOREHEAD_L, FOREHEAD_R = 54, 284    # temples
JAW_L, JAW_R = 172, 397             # jaw angles

OBLONG_MIN = 1.45   # length / cheek width at or above this -> long face
ROUND_MAX = 1.20    # at or below this -> short, wide face
WIDE_JAW = 0.90     # jaw ≥ 90% of cheek width -> strong jaw
NARROW = 0.80       # forehead and jaw both < 80% of cheeks -> diamond
HEART = 1.15        # forehead ≥ 115% of jaw -> heart


def _dist(p, q):
    return math.hypot(p[0] - q[0], p[1] - q[1])


def measure(landmarks):
    return {
        "length": _dist(landmarks[TOP], landmarks[CHIN]),
        "cheeks": _dist(landmarks[CHEEK_L], landmarks[CHEEK_R]),
        "forehead": _dist(landmarks[FOREHEAD_L], landmarks[FOREHEAD_R]),
        "jaw": _dist(landmarks[JAW_L], landmarks[JAW_R]),
    }


def classify_face_shape(m):
    """Rule-based face shape from the four measurements."""
    ratio = m["length"] / m["cheeks"]
    forehead, jaw = m["forehead"] / m["cheeks"], m["jaw"] / m["cheeks"]
    if ratio >= OBLONG_MIN:
        return "oblong"
    if forehead < NARROW and jaw < NARROW:
        return "diamond"
    if m["forehead"] >= m["jaw"] * HEART:
        return "heart"
    if jaw >= WIDE_JAW:          # strong, wide jaw
        return "square"
    if ratio <= ROUND_MAX:       # short and wide, soft jaw
        return "round"
    return "oval"


def face_shape_from_landmarks(landmarks):
    m = measure(landmarks)
    return {
        "face_shape": classify_face_shape(m),
        "face_ratios": {
            "length_to_width": round(m["length"] / m["cheeks"], 2),
            "forehead_to_cheeks": round(m["forehead"] / m["cheeks"], 2),
            "jaw_to_cheeks": round(m["jaw"] / m["cheeks"], 2),
        },
    }


# (frame, why) — first entries are the best picks
FRAMES = {
    "oval": {
        "about": "balanced proportions, so most frames suit you",
        "wear": [("Rectangle", "Clean lines add a little structure without upsetting your balance."),
                 ("Wayfarer", "A classic shape that sits naturally on balanced features."),
                 ("Aviator", "The soft teardrop follows your cheekbones."),
                 ("Cat-eye", "Lifts the eyes and adds a touch of drama.")],
        "avoid": [("Oversized", "Very large frames can hide your naturally even proportions.")],
    },
    "round": {
        "about": "soft curves and similar width and length",
        "wear": [("Rectangle", "Straight lines add angles and make the face look longer."),
                 ("Square", "Sharp corners contrast your soft curves."),
                 ("Wayfarer", "The strong top line adds definition."),
                 ("Cat-eye", "The upswept corners draw the eye up and out.")],
        "avoid": [("Round", "Repeats your curves and makes the face look rounder."),
                  ("Small frames", "Look tight on a fuller face.")],
    },
    "square": {
        "about": "a strong jaw and broad forehead",
        "wear": [("Round", "Curves soften a strong jaw."),
                 ("Oval", "A gentle shape that balances angular features."),
                 ("Aviator", "The rounded bottom softens the jawline."),
                 ("Rimless", "Light frames keep the look soft.")],
        "avoid": [("Square", "Repeats your angles and makes the face look boxy."),
                  ("Heavy rectangle", "Adds even more weight to the jaw line.")],
    },
    "heart": {
        "about": "a wider forehead and a narrow chin",
        "wear": [("Round", "Soft and light at the bottom, balancing a narrow chin."),
                 ("Aviator", "Wider at the bottom, which balances a wider forehead."),
                 ("Oval", "Keeps attention centred on your eyes."),
                 ("Rimless", "Doesn't add weight to the top of the face.")],
        "avoid": [("Cat-eye", "Top-heavy frames make the forehead look wider."),
                  ("Heavy browline", "A thick top bar adds width where you already have it.")],
    },
    "oblong": {
        "about": "a face longer than it is wide",
        "wear": [("Oversized", "Deep, wide frames make the face look shorter."),
                 ("Square", "Tall lenses break up the length."),
                 ("Wayfarer", "The strong horizontal line adds width."),
                 ("Round", "Curves soften a long face.")],
        "avoid": [("Narrow rectangle", "Shallow frames make a long face look longer."),
                  ("Small frames", "Get lost on a longer face.")],
    },
    "diamond": {
        "about": "wide cheekbones with a narrower forehead and jaw",
        "wear": [("Cat-eye", "Widens the brow line to balance your cheekbones."),
                 ("Oval", "Soft curves complement high cheekbones."),
                 ("Browline", "A strong top adds width to the forehead."),
                 ("Rimless", "Keeps the focus on your cheekbones.")],
        "avoid": [("Narrow frames", "Make the cheekbones look even wider."),
                  ("Boxy square", "Clashes with your angled cheekbones.")],
    },
}

FRAME_COLOURS = {
    "Spring": [("Light Tortoiseshell", "#C68E4E"), ("Gold", "#D4AF37"), ("Honey", "#E2A94B"),
               ("Coral", "#FF7F50")],
    "Summer": [("Silver", "#C0C0C0"), ("Rose Gold", "#B76E79"), ("Soft Grey", "#8C92AC"),
               ("Lavender", "#B57EDC")],
    "Autumn": [("Tortoiseshell", "#8B5A2B"), ("Bronze", "#A97142"), ("Olive", "#708238"),
               ("Brown", "#5C3317")],
    "Winter": [("Black", "#000000"), ("Silver", "#C0C0C0"), ("Navy", "#000080"),
               ("Burgundy", "#800020")],
}


def recommend_glasses(face_shape, season):
    if face_shape not in FRAMES:
        raise ValueError(f"face_shape must be one of {', '.join(FACE_SHAPES)}")
    f = FRAMES[face_shape]
    lead = f"Your {face_shape} face has {f['about']}."
    return {
        "face_shape": face_shape,
        "summary": lead,
        "frames": [{"shape": s, "reason": f"{lead} {why}"} for s, why in f["wear"]],
        "avoid": [{"shape": s, "reason": why} for s, why in f["avoid"]],
        "colours": frame_colours(season),
    }


def frame_colours(season):
    """Frame colours only need the season, so they can be shown before a face shape is known."""
    return [{"name": n, "hex": h,
             "reason": f"{n} frames suit your {season} palette ({SEASON_TRAITS[season]})."}
            for n, h in FRAME_COLOURS[season]]
