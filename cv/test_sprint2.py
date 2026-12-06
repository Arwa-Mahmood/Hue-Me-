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
from cv.recommend import build_recommendations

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
@pytest.mark.parametrize("hour,expected", [(6, "night"), (7, "day"), (16, "day"), (17, "evening"),
                                           (20, "evening"), (21, "night"), (0, "night")])
def test_time_of_day(hour, expected):
    assert context.time_of_day(hour) == expected


@pytest.mark.parametrize("month,expected", [(12, "winter"), (1, "winter"), (3, "mild"),
                                            (6, "summer"), (10, "mild"), (11, "winter")])
def test_weather_season_north(month, expected):
    assert context.weather_season(month) == expected


def test_weather_season_south_flipped():
    assert context.weather_season(1, "south") == "summer"
    assert context.weather_season(7, "south") == "winter"


def test_winter_evening_is_deeper():
    c = context.describe(hour=19, month=12)
    assert c["label"] == "Winter evening"
    assert c["mood"] == "deeper"
    assert c["shift"] == 1.0


def test_summer_day_is_lighter():
    c = context.describe(hour=12, month=6)
    assert c["mood"] == "lighter" and c["shift"] < 0


def test_mild_day_is_core():
    assert context.describe(hour=10, month=3)["mood"] == "core"


def test_adjust_colour_direction():
    L0 = hex_to_lab("#B7410E")[0]
    assert hex_to_lab(context.adjust_colour("#B7410E", 1.0))[0] < L0
    assert hex_to_lab(context.adjust_colour("#B7410E", -0.6))[0] > L0
    assert context.adjust_colour("#b7410e", 0) == "#B7410E"


@pytest.mark.parametrize("h", ["#000000", "#FFFFFF", "#808080"])
def test_neutrals_not_shifted(h):
    assert context.adjust_colour(h, 1.0) == h and context.adjust_colour(h, -0.6) == h


def test_bad_hour_rejected():
    with pytest.raises(ValueError):
        context.time_of_day(24)


def test_defaults_to_now():
    c = context.describe()
    assert 0 <= c["hour"] <= 23 and 1 <= c["month"] <= 12


# ---------- 5. Recommendations + 'Why this?' ----------
def test_winter_evening_adds_jewel_tones():
    rec = build_recommendations(analyse_hex("#8D5524"), hour=19, month=12)
    assert rec["accents"] and all(a["kind"] == "jewel" for a in rec["accents"])
    assert "deepened" in rec["context_note"]


def test_summer_day_adds_fresh_accents():
    rec = build_recommendations(analyse_hex("#FFDFC4"), hour=12, month=6)
    assert rec["accents"] and all(a["kind"] == "fresh" for a in rec["accents"])


def test_every_item_has_hex_and_reason():
    rec = build_recommendations(analyse_hex("#C68642"), hour=21, month=1)
    for item in rec["wear"] + rec["avoid"] + rec["accents"]:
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
    for group in (palettes.JEWEL, palettes.FRESH):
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
