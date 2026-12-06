"""Database side of saved outfits and try-on history.

Saved outfits: pieces picked in the Outfit Builder, kept per account (shown in Try on and History).
Try-ons: what the user tried on (lipstick shade, frames, clothing colour) and when. The photo
itself is never stored.
"""
import os
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb


def _conn():
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return psycopg.connect(url, row_factory=dict_row)


def init_activity():
    with _conn() as c:
        c.execute("""
            CREATE TABLE IF NOT EXISTS saved_outfits (
                outfit_id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
                pieces JSONB NOT NULL,              -- [{key, name, colour_name, hex, slot}]
                created_at TIMESTAMP NOT NULL DEFAULT now()
            )""")
        c.execute("""
            CREATE TABLE IF NOT EXISTS tryon_history (
                tryon_id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
                kind TEXT NOT NULL,                 -- 'lipstick', 'glasses' or 'clothes'
                label TEXT NOT NULL,                -- e.g. "Velvet Lip (Brick)"
                hex TEXT NOT NULL,
                style TEXT,                         -- frame style, glasses only
                created_at TIMESTAMP NOT NULL DEFAULT now()
            )""")
        c.execute("CREATE INDEX IF NOT EXISTS saved_outfits_user_idx ON saved_outfits (user_id, created_at DESC)")
        c.execute("CREATE INDEX IF NOT EXISTS tryon_history_user_idx ON tryon_history (user_id, created_at DESC)")


# ---------- saved outfits ----------
def list_outfits(user_id, limit=50):
    with _conn() as c:
        return c.execute(
            "SELECT outfit_id, pieces, created_at FROM saved_outfits "
            "WHERE user_id = %s ORDER BY created_at DESC LIMIT %s",
            (user_id, limit),
        ).fetchall()


def save_outfit(user_id, pieces):
    with _conn() as c:
        return c.execute(
            "INSERT INTO saved_outfits (user_id, pieces) VALUES (%s, %s) "
            "RETURNING outfit_id, pieces, created_at",
            (user_id, Jsonb(pieces)),
        ).fetchone()


def delete_outfit(user_id, outfit_id):
    with _conn() as c:
        cur = c.execute("DELETE FROM saved_outfits WHERE outfit_id = %s AND user_id = %s", (outfit_id, user_id))
        return cur.rowcount > 0


# ---------- try-ons ----------
def save_tryon(user_id, kind, label, hex_code, style=None):
    """Record one try-on. Never raises: history must not break the preview the user asked for."""
    try:
        with _conn() as c:
            c.execute(
                "INSERT INTO tryon_history (user_id, kind, label, hex, style) VALUES (%s, %s, %s, %s, %s)",
                (user_id, kind, label, hex_code, style),
            )
    except Exception as e:  # noqa: BLE001
        print(f"[activity] could not save try-on for user {user_id}: {e}")


def list_tryons(user_id, limit=50):
    with _conn() as c:
        return c.execute(
            "SELECT tryon_id, kind, label, hex, style, created_at FROM tryon_history "
            "WHERE user_id = %s ORDER BY created_at DESC LIMIT %s",
            (user_id, limit),
        ).fetchall()


def delete_tryon(user_id, tryon_id):
    with _conn() as c:
        cur = c.execute("DELETE FROM tryon_history WHERE tryon_id = %s AND user_id = %s", (tryon_id, user_id))
        return cur.rowcount > 0
