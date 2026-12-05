import os

import psycopg
from psycopg.rows import dict_row


def _conn():
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return psycopg.connect(url, row_factory=dict_row)


def init_accessibility():
    with _conn() as c:
        c.execute("""
            CREATE TABLE IF NOT EXISTS accessibility_settings (
                user_id INTEGER PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
                font_scale INTEGER NOT NULL DEFAULT 100,
                theme TEXT NOT NULL DEFAULT 'day',
                colour_vision TEXT NOT NULL DEFAULT 'none',
                high_contrast BOOLEAN NOT NULL DEFAULT FALSE,
                updated_at TIMESTAMP NOT NULL DEFAULT now()
            )""")


_COLS = "font_scale, theme, colour_vision, high_contrast"


def get_settings(user_id):
    with _conn() as c:
        return c.execute(
            f"SELECT {_COLS} FROM accessibility_settings WHERE user_id = %s", (user_id,)
        ).fetchone()


def save_settings(user_id, s):
    with _conn() as c:
        return c.execute(
            f"""INSERT INTO accessibility_settings
                    (user_id, font_scale, theme, colour_vision, high_contrast, updated_at)
                VALUES (%s, %s, %s, %s, %s, now())
                ON CONFLICT (user_id) DO UPDATE SET
                    font_scale = EXCLUDED.font_scale, theme = EXCLUDED.theme,
                    colour_vision = EXCLUDED.colour_vision,
                    high_contrast = EXCLUDED.high_contrast, updated_at = now()
                RETURNING {_COLS}""",
            (user_id, s["font_scale"], s["theme"], s["colour_vision"], s["high_contrast"]),
        ).fetchone()
