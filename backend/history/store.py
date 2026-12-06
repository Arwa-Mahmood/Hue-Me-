"""Database side of analysis history (US18).

Every colour analysis (manual hex or photo) is saved here with its date, so returning
users can see how their results changed. Other modules call save_analysis() after they
run an analysis; nothing else writes to this table.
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


def init_history():
    with _conn() as c:
        c.execute("""
            CREATE TABLE IF NOT EXISTS analysis_history (
                history_id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
                source TEXT NOT NULL,                 -- 'hex' or 'photo'
                skin_hex TEXT NOT NULL,
                undertone TEXT NOT NULL,
                detected_undertone TEXT,
                depth TEXT,
                season TEXT NOT NULL,
                confidence REAL,
                lab_l REAL, lab_a REAL, lab_b REAL,
                ita REAL,
                details JSONB NOT NULL DEFAULT '{}',  -- anything extra (palette, notes...)
                created_at TIMESTAMP NOT NULL DEFAULT now()
            )""")
        c.execute(
            "CREATE INDEX IF NOT EXISTS analysis_history_user_idx "
            "ON analysis_history (user_id, created_at DESC)"
        )


def save_analysis(user_id, result, source="hex"):
    """Record one analysis. `result` is a dict with at least skin_hex, undertone and season.

    Optional keys: detected_undertone, depth, confidence, lab (L, a, b), ita, details.
    Never raises: a history problem must not break the analysis the user asked for.
    """
    lab = result.get("lab") or (None, None, None)
    try:
        with _conn() as c:
            return c.execute(
                """INSERT INTO analysis_history
                       (user_id, source, skin_hex, undertone, detected_undertone, depth,
                        season, confidence, lab_l, lab_a, lab_b, ita, details)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                   RETURNING history_id""",
                (user_id, source, result["skin_hex"], result["undertone"],
                 result.get("detected_undertone"), result.get("depth"), result["season"],
                 result.get("confidence"), lab[0], lab[1], lab[2], result.get("ita"),
                 Jsonb(result.get("details") or {})),
            ).fetchone()["history_id"]
    except Exception as e:  # noqa: BLE001
        print(f"[history] could not save analysis for user {user_id}: {e}")
        return None


_LIST_COLS = "history_id, source, skin_hex, undertone, season, confidence, created_at"
_ALL_COLS = (_LIST_COLS + ", detected_undertone, depth, lab_l, lab_a, lab_b, ita, details")


def list_history(user_id, limit=50):
    with _conn() as c:
        return c.execute(
            f"""SELECT {_LIST_COLS} FROM analysis_history
                WHERE user_id = %s ORDER BY created_at DESC LIMIT %s""",
            (user_id, limit),
        ).fetchall()


def get_entry(user_id, history_id):
    with _conn() as c:
        return c.execute(
            f"SELECT {_ALL_COLS} FROM analysis_history WHERE history_id = %s AND user_id = %s",
            (history_id, user_id),
        ).fetchone()


def delete_entry(user_id, history_id):
    with _conn() as c:
        cur = c.execute(
            "DELETE FROM analysis_history WHERE history_id = %s AND user_id = %s",
            (history_id, user_id),
        )
        return cur.rowcount > 0
