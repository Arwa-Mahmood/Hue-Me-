import os

import psycopg
from psycopg.rows import dict_row


def _conn():
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return psycopg.connect(url, row_factory=dict_row)


def init_analysis():
    """US10: remember whether the user corrected their detected tone.
    FR11: remember the face shape (detected from a selfie or picked by hand)."""
    with _conn() as c:
        c.execute("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS corrected BOOLEAN NOT NULL DEFAULT FALSE")
        c.execute("ALTER TABLE profiles ADD COLUMN IF NOT EXISTS face_shape TEXT")


def set_corrected(user_id, corrected: bool):
    with _conn() as c:
        c.execute("UPDATE profiles SET corrected = %s WHERE user_id = %s", (corrected, user_id))


def get_corrected(user_id) -> bool:
    with _conn() as c:
        row = c.execute("SELECT corrected FROM profiles WHERE user_id = %s", (user_id,)).fetchone()
    return bool(row and row["corrected"])


def get_face_shape(user_id):
    with _conn() as c:
        row = c.execute("SELECT face_shape FROM profiles WHERE user_id = %s", (user_id,)).fetchone()
    return row["face_shape"] if row else None


def set_face_shape(user_id, face_shape):
    with _conn() as c:
        c.execute("UPDATE profiles SET face_shape = %s WHERE user_id = %s", (face_shape, user_id))


def save_correction(user_id, undertone, depth, season):
    with _conn() as c:
        c.execute(
            """UPDATE profiles SET undertone = %s, depth = %s, season = %s,
                                   corrected = TRUE, updated_at = now()
               WHERE user_id = %s""",
            (undertone, depth, season, user_id))


_SHADE_SQL = """SELECT ps.shade_id, ps.shade_name, ps.shade_hex, ps.lab_l, ps.lab_a, ps.lab_b,
                      ps.undertone, p.product_id, p.brand, p.name AS product_name,
                      p.category, p.product_type, p.buy_link
               FROM product_shades ps
               JOIN products p ON p.product_id = ps.product_id"""


def get_all_shades():
    """Every shade of every product, in one query (makeup page loads all tabs at once)."""
    with _conn() as c:
        return c.execute(_SHADE_SQL).fetchall()


def get_shades(category):
    """Every shade of every product in a category, with the product's details."""
    with _conn() as c:
        return c.execute(
            """SELECT ps.shade_id, ps.shade_name, ps.shade_hex, ps.lab_l, ps.lab_a, ps.lab_b,
                      ps.undertone, p.product_id, p.brand, p.name AS product_name,
                      p.category, p.product_type, p.buy_link
               FROM product_shades ps
               JOIN products p ON p.product_id = ps.product_id
               WHERE lower(p.category) = lower(%s)""",
            (category,)).fetchall()
