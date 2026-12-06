"""Sprint 2 tests (Arwa): photo pipeline, correction, ΔE matching,
time/season logic and 'Why this?' reasons.

Run from the repo root:   python -m pytest cv -q
"""
import re
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))   # repo root

from cv.color import (analyse_hex, analyse_lab, correct_analysis, delta_e, hex_to_lab,
                      hex_to_rgb, lab_to_hex)
from cv import context, explain, matching, palettes, photo
from cv.recommend import build_all, build_recommendations

HEX_RE = re.compile(r"^#[0-9A-F]{6}$")


# ---------- LAB -> hex round trip ----------
@pytest.mark.parametrize("h", ["#E0AC69", "#C68642", "#8D5524", "#FFDFC4", "#000000", "#FFFFFF",
                               "#50C878", "#0F52BA"])
def test_lab_to_hex_round_trip(h):
    back = lab_to_hex(hex_to_lab(h))
    assert all(abs(x - y) <= 1 for x, y in zip(hex_to_rgb(h), hex_to_rgb(back)))


def test_analyse_lab_same_as_hex():
    a, b = analyse_lab(hex_to_lab("#C68642")), analyse_hex("#C68642")
    for k in ("lab", "ita", "depth", "undertone", "season", "confidence"):
        assert a[k] == b[k]


# ---------- 2. Correct tone (US10) ----------
def test_correction_recalculates_season():
    base = analyse_hex("#E0AC69")            # olive + light -> Autumn
    fixed = correct_analysis(base, undertone="cool")
    assert fixed["season"] == "Summer"       # cool + light
    assert fixed["corrected"] is True
    assert fixed["detected_undertone"] == "olive"
    assert fixed["detected_season"] == "Autumn"


def test_correction_depth_override():
    fixed = correct_analysis(analyse_hex("#E0AC69"), undertone="cool", depth="deep")
    assert fixed["season"] == "Winter"


def test_correction_same_values_not_marked():
    base = analyse_hex("#E0AC69")
    assert correct_analysis(base, undertone=base["undertone"])["corrected"] is False


@pytest.mark.parametrize("kw", [{"undertone": "pink"}, {"depth": "medium"}])
def test_correction_rejects_bad_values(kw):
    with pytest.raises(ValueError):
        correct_analysis(analyse_hex("#E0AC69"), **kw)


# ---------- 3. ΔE matching ----------
def _shade(name, hex_code, with_lab=True, **extra):
    s = {"shade_name": name, "shade_hex": hex_code, "lab_l": None, "lab_a": None, "lab_b": None, **extra}
    if with_lab:
        s["lab_l"], s["lab_a"], s["lab_b"] = hex_to_lab(hex_code)
    return s


def test_skin_matching_filters_and_ranks():
    skin = hex_to_lab("#C68642")
    shades = [
        _shade("Far", "#8D5524"),
        _shade("Exact", "#C68642"),
        _shade("Close", "#C4874A"),
        _shade("No LAB stored", "#C78743", with_lab=False),
    ]
    out = matching.rank_skin_matches(skin, shades)
    names = [r["shade_name"] for r in out["results"]]
    assert out["close_matches_found"] is True
    assert "Far" not in names
    assert names[0] == "Exact"
    assert all(r["delta_e"] <= 3.0 for r in out["results"])
    assert [r["rank"] for r in out["results"]] == list(range(1, len(names) + 1))
    assert out["results"][0]["match_score"] == 100.0
    assert out["results"][0]["delta_e"] <= out["results"][-1]["delta_e"]


def test_skin_matching_threshold_is_inclusive():
    skin = (60.0, 15.0, 25.0)
    s = {"shade_name": "Edge", "shade_hex": "#000000", "lab_l": 63.0, "lab_a": 15.0, "lab_b": 25.0}
    assert matching.rank_skin_matches(skin, [s])["results"][0]["close_match"] is True


def test_skin_matching_returns_nearest_when_none_close():
    out = matching.rank_skin_matches(hex_to_lab("#FFDFC4"), [_shade("Deep", "#6B4226"),
                                                            _shade("Mid", "#C68642")])
    assert out["close_matches_found"] is False
    assert out["results"][0]["shade_name"] == "Mid"
    assert "swatch it" in out["results"][0]["reason"]


def test_lipstick_uses_palette():
    autumn = analyse_hex("#C68642")
    assert autumn["season"] == "Autumn"
    shades = [_shade("Brick", "#9E3D2F"), _shade("Neon Pink", "#FF10F0")]
    out = matching.match_products("lipstick", autumn, shades)
    assert out["method"] == "palette"
    assert out["results"][0]["shade_name"] == "Brick"
    assert out["results"][0]["nearest_palette_colour"] == "Brick Red"


def test_unknown_category_rejected():
    with pytest.raises(ValueError):
        matching.match_products("mascara", analyse_hex("#C68642"), [])


def test_delta_e_symmetry():
    a, b = hex_to_lab("#E0AC69"), hex_to_lab("#C68642")
    assert delta_e(a, b) == pytest.approx(delta_e(b, a))


# ---------- 4. Time / season logic ----------
@pytest.mark.parametrize("hour,expected", [(5, "night"), (6, "day"), (12, "day"), (17, "day"),
                                           (18, "night"), (23, "night"), (0, "night")])
def test_time_of_day(hour, expected):
    assert context.time_of_day(hour) == expected


@pytest.mark.parametrize("month,expected", [(12, "winter"), (1, "winter"), (2, "winter"), (3, "spring"),
                                            (5, "spring"), (6, "summer"), (8, "summer"), (9, "autumn"),
                                            (11, "autumn")])
def test_weather_season_north(month, expected):
    assert context.weather_season(month) == expected


def test_weather_season_south_flipped():
    assert context.weather_season(1, "south") == "summer"
    assert context.weather_season(7, "south") == "winter"


def test_right_now_comes_from_clock_values():
    c = context.describe(hour=19, month=12)
    assert c["label"] == "Winter night" and c["source"] == "clock" and c["key"] == "winter-night"


def test_chosen_context():
    c = context.describe(time="day", weather="spring")
    assert c["label"] == "Spring day" and c["source"] == "chosen"


def test_night_is_deeper_than_day():
    day = context.describe(time="day", weather="autumn")["style"]
    night = context.describe(time="night", weather="autumn")["style"]
    assert night["dL"] < day["dL"] and night["L"] < day["L"] and night["C"] > day["C"]


def test_adjust_colour_direction():
    L0 = hex_to_lab("#B7410E")[0]
    winter_night = context.describe(time="night", weather="winter")["style"]
    summer_day = context.describe(time="day", weather="summer")["style"]
    assert hex_to_lab(context.adjust_colour("#B7410E", winter_night))[0] < L0
    assert hex_to_lab(context.adjust_colour("#B7410E", summer_day))[0] > L0


@pytest.mark.parametrize("h", ["#000000", "#FFFFFF", "#808080"])
def test_neutrals_not_shifted(h):
    for w in context.WEATHERS:
        for t in context.TIMES:
            assert context.adjust_colour(h, context.describe(time=t, weather=w)["style"]) == h


@pytest.mark.parametrize("kw", [{"hour": 24}, {"time": "evening", "weather": "winter"},
                                {"time": "day", "weather": "mild"}])
def test_bad_context_rejected(kw):
    with pytest.raises(ValueError):
        context.describe(**kw) if "hour" not in kw else context.time_of_day(kw["hour"])


def test_defaults_to_now():
    c = context.describe()
    assert c["time_of_day"] in context.TIMES and c["weather"] in context.WEATHERS


# ---------- 5. Recommendations + 'Why this?' ----------
@pytest.mark.parametrize("undertone,depth", [("warm", "light"), ("cool", "light"), ("warm", "deep"),
                                             ("cool", "deep")])   # Spring, Summer, Autumn, Winter
def test_every_combination_sorts_differently(undertone, depth):
    out = build_all(correct_analysis(analyse_hex("#C68642"), undertone=undertone, depth=depth),
                    hour=19, month=12)
    orders = {tuple(c["name"] for c in v["wear"]) for v in out["options"].values()}
    assert len(out["options"]) == 8 and len(orders) == 8


def test_build_all_shape():
    out = build_all(analyse_hex("#C68642"), hour=19, month=12)
    assert out["now"]["context"]["label"] == "Winter night"
    assert out["palette"]["context"] is None and not out["palette"]["accents"]
    assert [c["name"] for c in out["palette"]["wear"]] == [c["name"] for c in palettes.wear(out["season"])]
    assert out["wear_note"] and out["avoid_notes"]
    assert sum(c["top_pick"] for c in out["now"]["wear"]) == 4


def test_now_equals_its_option():
    out = build_all(analyse_hex("#C68642"), hour=12, month=6)
    assert out["now"]["wear"] == out["options"]["summer-day"]["wear"]


def test_night_adds_jewel_tones():
    rec = build_recommendations(analyse_hex("#8D5524"), time="night", weather="summer")
    assert rec["accents"] and all(a["kind"] == "jewel" for a in rec["accents"])
    assert "Jewel" in rec["accent_note"]


def test_spring_day_adds_seasonal_accents():
    rec = build_recommendations(analyse_hex("#FFDFC4"), time="day", weather="spring")
    assert rec["accents"] and all(a["kind"] == "seasonal" for a in rec["accents"])


def test_avoid_notes_group_by_reason():
    notes = explain.avoid_notes(palettes.avoid("Summer"), "Summer")
    warm = [n for n in notes if "too warm" in n][0]
    assert warm.startswith("Orange, Mustard, Rust and Camel are too warm")
    assert len(notes) == len({c["why"] for c in palettes.avoid("Summer")})


def test_every_item_has_hex_and_reason():
    out = build_all(analyse_hex("#C68642"), hour=21, month=1)
    views = [out["palette"], out["now"], *out["options"].values()]
    for item in out["avoid"] + [c for v in views for c in v["wear"] + v["accents"]]:
        assert HEX_RE.match(item["hex"]), item
        assert item["reason"] and item["name"] in item["reason"]


def test_rust_reason_example_from_backlog():
    reason = explain.wear_reason("Rust", "Autumn", "warm")
    assert reason.startswith("Rust suits your Autumn palette")
    assert "warm undertone" in reason


def test_season_summary_mentions_derivation():
    a = analyse_hex("#E0AC69")
    text = explain.season_summary(a)
    assert "ITA°" in text and a["season"] in text
    fixed = correct_analysis(a, undertone="cool")
    assert "you adjusted" in explain.season_summary(fixed)


def test_palettes_complete_and_valid():
    for season in ("Spring", "Summer", "Autumn", "Winter"):
        assert len(palettes.wear(season)) >= 8
        assert len(palettes.avoid(season)) >= 5
        for c in palettes.wear(season) + palettes.avoid(season):
            assert HEX_RE.match(c["hex"]), c
        for c in palettes.avoid(season):
            assert c["why"] in explain.AVOID_KEYS
    for group in [palettes.JEWEL, *palettes.DAY_ACCENTS.values()]:
        for items in group.values():
            assert all(HEX_RE.match(h) for _, h in items)


# ---------- 1. Photo analysis ----------
def _fake_face(skin=(198, 134, 66), size=600):
    """A flat skin-coloured 'face' with dark 'hair' patches and bright shine
    spots, plus landmarks laid out like a real face mesh."""
    img = np.full((size, size, 3), (40, 90, 160), np.uint8)       # blue background
    img[100:500, 150:450] = skin
    rng = np.random.default_rng(0)
    landmarks = [(300.0, 300.0)] * 478
    landmarks[photo.FACE_LEFT] = (150.0, 300.0)
    landmarks[photo.FACE_RIGHT] = (450.0, 300.0)
    pts = {"forehead": (300, 160), "left_cheek": (220, 330), "right_cheek": (380, 330)}
    for region, idxs in photo.REGIONS.items():
        cx, cy = pts[region]
        for i in idxs:
            landmarks[i] = (cx + rng.uniform(-15, 15), cy + rng.uniform(-10, 10))
    img[150:165, 290:310] = (20, 15, 10)        # hair strand on the forehead
    img[325:330, 215:225] = (255, 255, 250)     # shine on the cheek
    return img, landmarks


def test_photo_pipeline_recovers_skin_colour():
    img, lms = _fake_face()
    out = photo.analyse_from_landmarks(img, lms)
    assert out["skin_hex"] == "#C68642"
    assert out["season"] == analyse_hex("#C68642")["season"]
    assert set(out["regions_used"]) == {"forehead", "left_cheek", "right_cheek"}
    assert out["pixels_used"] > 100


def test_photo_face_too_small():
    img, lms = _fake_face()
    lms[photo.FACE_LEFT], lms[photo.FACE_RIGHT] = (290.0, 300.0), (310.0, 300.0)
    with pytest.raises(photo.PhotoError) as e:
        photo.analyse_from_landmarks(img, lms)
    assert e.value.code == "face_too_small"


@pytest.mark.parametrize("data,code", [(b"", "invalid_image"), (b"GIF89a....", "invalid_image"),
                                       (b"\xff\xd8\xff" + b"0" * 50, "invalid_image")])
def test_photo_rejects_bad_files(data, code):
    with pytest.raises(photo.PhotoError) as e:
        photo.decode_image(data)
    assert e.value.code == code


def test_photo_decodes_png_and_downscales():
    import cv2
    ok, buf = cv2.imencode(".png", np.zeros((2000, 1500, 3), np.uint8))
    rgb = photo.decode_image(buf.tobytes())
    assert max(rgb.shape[:2]) == photo.MAX_SIDE


@pytest.mark.skipif(not photo.MODEL_PATH.exists(), reason="face model not downloaded")
def test_photo_no_face_with_real_model():
    import cv2
    ok, buf = cv2.imencode(".jpg", np.full((400, 400, 3), 200, np.uint8))
    with pytest.raises(photo.PhotoError) as e:
        photo.analyse_photo(buf.tobytes())
    assert e.value.code == "no_face"


# ---------- Glasses (FR11) ----------
from cv import glasses


@pytest.mark.parametrize("m,expected", [
    ({"length": 160, "cheeks": 100, "forehead": 90, "jaw": 80}, "oblong"),
    ({"length": 130, "cheeks": 100, "forehead": 75, "jaw": 70}, "diamond"),
    ({"length": 130, "cheeks": 100, "forehead": 95, "jaw": 75}, "heart"),
    ({"length": 130, "cheeks": 100, "forehead": 95, "jaw": 92}, "square"),
    ({"length": 115, "cheeks": 100, "forehead": 88, "jaw": 82}, "round"),
    ({"length": 135, "cheeks": 100, "forehead": 88, "jaw": 82}, "oval"),
])
def test_face_shape_rules(m, expected):
    assert glasses.classify_face_shape(m) == expected


def _face_landmarks(length, cheeks, forehead, jaw):
    lms = [(0.0, 0.0)] * 478
    lms[glasses.TOP], lms[glasses.CHIN] = (0.0, 0.0), (0.0, float(length))
    lms[glasses.CHEEK_L], lms[glasses.CHEEK_R] = (-cheeks / 2, 50.0), (cheeks / 2, 50.0)
    lms[glasses.FOREHEAD_L], lms[glasses.FOREHEAD_R] = (-forehead / 2, 20.0), (forehead / 2, 20.0)
    lms[glasses.JAW_L], lms[glasses.JAW_R] = (-jaw / 2, 100.0), (jaw / 2, 100.0)
    return lms


def test_face_shape_from_landmarks():
    out = glasses.face_shape_from_landmarks(_face_landmarks(135, 100, 88, 82))
    assert out["face_shape"] == "oval"
    assert out["face_ratios"]["length_to_width"] == 1.35


@pytest.mark.parametrize("shape", glasses.FACE_SHAPES)
@pytest.mark.parametrize("season", ["Spring", "Summer", "Autumn", "Winter"])
def test_glasses_recs_complete(shape, season):
    rec = glasses.recommend_glasses(shape, season)
    assert len(rec["frames"]) >= 3 and rec["avoid"]
    assert all(f["reason"] for f in rec["frames"] + rec["avoid"])
    assert all(HEX_RE.match(c["hex"]) and season in c["reason"] for c in rec["colours"])
    worn = {f["shape"] for f in rec["frames"]}
    assert not worn & {a["shape"] for a in rec["avoid"]}     # never both wear and avoid


def test_round_face_avoids_round_frames():
    rec = glasses.recommend_glasses("round", "Autumn")
    assert "Round" in [a["shape"] for a in rec["avoid"]]
    assert rec["frames"][0]["shape"] == "Rectangle"


def test_glasses_bad_shape():
    with pytest.raises(ValueError):
        glasses.recommend_glasses("triangle", "Autumn")


def test_photo_result_includes_face_shape():
    img, lms = _fake_face()
    out = photo.analyse_from_landmarks(img, lms)
    assert out["face_shape"] in glasses.FACE_SHAPES


def test_match_all_groups_categories():
    a = analyse_hex("#C68642")
    shades = [_shade("F1", "#C68642", category="Foundation"), _shade("L1", "#9E3D2F", category="lipstick")]
    out = matching.match_all(a, shades)
    assert set(out) == {"foundation", "concealer", "lipstick", "blush"}
    assert out["foundation"]["results"][0]["shade_name"] == "F1"
    assert out["concealer"]["results"] == [] and "No concealer" in out["concealer"]["message"]
    assert out["lipstick"]["method"] == "palette"


def test_frame_colours_without_face_shape():
    assert len(glasses.frame_colours("Winter")) == 4
