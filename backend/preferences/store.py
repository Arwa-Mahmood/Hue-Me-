"""Database side of makeup and glasses preferences (profile completion data)."""
import os
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb


def _conn():
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return psycopg.connect(url, row_factory=dict_row)


def init_preferences():
    with _conn() as c:
        c.execute("""
            CREATE TABLE IF NOT EXISTS user_makeup_preferences (
                user_id INTEGER PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
                -- makeup
                makeup_style TEXT NOT NULL DEFAULT 'natural',
                finish TEXT NOT NULL DEFAULT 'satin',
                coverage TEXT NOT NULL DEFAULT 'medium',
                interested_in JSONB NOT NULL DEFAULT '[]',   -- e.g. ["Foundation", "Lipstick"]
                favourite_lip_colours JSONB NOT NULL DEFAULT '[]',  -- [{name, hex}]
                -- glasses
                wears_glasses BOOLEAN NOT NULL DEFAULT false,
                face_shape TEXT,
                frame_styles JSONB NOT NULL DEFAULT '[]',    -- e.g. ["round", "cat-eye"]
                frame_colours JSONB NOT NULL DEFAULT '[]',   -- [{name, hex}]
                updated_at TIMESTAMP NOT NULL DEFAULT now()
            )""")


_COLS = ("makeup_style, finish, coverage, interested_in, favourite_lip_colours, "
         "wears_glasses, face_shape, frame_styles, frame_colours")
_JSON = ("interested_in", "favourite_lip_colours", "frame_styles", "frame_colours")


def get_preferences(user_id):
    with _conn() as c:
        return c.execute(
            f"SELECT {_COLS} FROM user_makeup_preferences WHERE user_id = %s", (user_id,)
        ).fetchone()


def save_preferences(user_id, p):
    values = [Jsonb(p[k]) if k in _JSON else p[k] for k in _COLS.split(", ")]
    with _conn() as c:
        return c.execute(
            f"""INSERT INTO user_makeup_preferences (user_id, {_COLS}, updated_at)
                VALUES (%s, {", ".join(["%s"] * len(values))}, now())
                ON CONFLICT (user_id) DO UPDATE SET
                    {", ".join(f"{k} = EXCLUDED.{k}" for k in _COLS.split(", "))},
                    updated_at = now()
                RETURNING {_COLS}""",
            (user_id, *values),
        ).fetchone()
