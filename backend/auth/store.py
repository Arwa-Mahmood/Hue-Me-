import os
import psycopg
from psycopg.rows import dict_row

def _conn():
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return psycopg.connect(url, row_factory=dict_row)

def init_db():
    with _conn() as c:
        c.execute("""
            CREATE TABLE IF NOT EXISTS otps (
                key TEXT PRIMARY KEY,
                code_hash TEXT NOT NULL,
                expires_at TIMESTAMP NOT NULL
            )""")
        c.execute("""
            CREATE TABLE IF NOT EXISTS pending_users (
                email TEXT PRIMARY KEY,
                password_hash TEXT NOT NULL
            )""")
        c.execute("ALTER TABLE otps ADD COLUMN IF NOT EXISTS tries INTEGER NOT NULL DEFAULT 0")
        c.execute("ALTER TABLE otps ADD COLUMN IF NOT EXISTS tries_since TIMESTAMP")
        c.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone_number TEXT")
        c.execute("ALTER TABLE pending_users ADD COLUMN IF NOT EXISTS name TEXT")
        c.execute("ALTER TABLE pending_users ADD COLUMN IF NOT EXISTS phone_number TEXT")

_USER_COLS = ("user_id, name, email, phone_number, password_hash, "
              "COALESCE(is_active, TRUE) AS is_active, "
              "CASE WHEN is_admin THEN 'admin' ELSE 'user' END AS role")

def get_user(email):
    with _conn() as c:
        return c.execute(
            f"SELECT {_USER_COLS} FROM users WHERE email = %s", (email,)
        ).fetchone()

def create_user(email, password_hash, role="user", name=None, phone_number=None):
    name = name or email.split("@")[0]
    with _conn() as c:
        return c.execute(
            "INSERT INTO users (name, email, phone_number, password_hash, is_active, is_admin) "
            f"VALUES (%s, %s, %s, %s, TRUE, %s) RETURNING {_USER_COLS}",
            (name, email, phone_number, password_hash, role == "admin")).fetchone()
    
def update_password(email, password_hash):
    with _conn() as c:
        c.execute("UPDATE users SET password_hash = %s WHERE email = %s",
                  (password_hash, email))

def save_otp(key, code_hash, expires_at, now, reset_before):
    """Save a new code. The wrong-try count carries over unless it started before reset_before."""
    with _conn() as c:
        c.execute(
            """INSERT INTO otps (key, code_hash, expires_at, tries, tries_since)
               VALUES (%s, %s, %s, 0, %s)
               ON CONFLICT (key) DO UPDATE SET
                   code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at,
                   tries = CASE WHEN COALESCE(otps.tries_since <= %s, TRUE)
                                THEN 0 ELSE otps.tries END,
                   tries_since = CASE WHEN COALESCE(otps.tries_since <= %s, TRUE)
                                      THEN EXCLUDED.tries_since ELSE otps.tries_since END""",
            (key, code_hash, expires_at, now, reset_before, reset_before))

def use_otp_try(key, max_tries):
    """Use up one try and return the code's hash, or None when there are no tries left."""
    with _conn() as c:
        row = c.execute(
            "UPDATE otps SET tries = tries + 1 WHERE key = %s AND tries < %s RETURNING code_hash",
            (key, max_tries)).fetchone()
        return row["code_hash"] if row else None

def get_otp(key):
    with _conn() as c:
        return c.execute(
            "SELECT code_hash, expires_at FROM otps WHERE key = %s", (key,)
        ).fetchone()

def delete_otp(key, code_hash):
    with _conn() as c:
        return c.execute("DELETE FROM otps WHERE key = %s AND code_hash = %s",
                         (key, code_hash)).rowcount == 1

def save_pending(email, password_hash, name=None, phone_number=None):
    with _conn() as c:
        c.execute(
            "INSERT INTO pending_users (email, password_hash, name, phone_number) "
            "VALUES (%s, %s, %s, %s) ON CONFLICT (email) DO UPDATE SET "
            "password_hash = EXCLUDED.password_hash, name = EXCLUDED.name, "
            "phone_number = EXCLUDED.phone_number",
            (email, password_hash, name, phone_number))

def get_pending(email):
    with _conn() as c:
        return c.execute(
            "SELECT email, password_hash, name, phone_number FROM pending_users WHERE email = %s",
            (email,)).fetchone()

def delete_pending(email):
    with _conn() as c:
        c.execute("DELETE FROM pending_users WHERE email = %s", (email,))

def delete_user(user_id, email):
    with _conn() as c:
        c.execute("DELETE FROM otps WHERE key IN (%s, %s)", (f"reset:{email}", f"signup:{email}"))
        c.execute("DELETE FROM pending_users WHERE email = %s", (email,))
        c.execute("DELETE FROM users WHERE user_id = %s", (user_id,))

def get_user_by_id(user_id):
    with _conn() as c:
        return c.execute(f"SELECT {_USER_COLS} FROM users WHERE user_id = %s",
                         (user_id,)).fetchone()

def list_users():
    with _conn() as c:
        return c.execute(
            "SELECT user_id, name, email, phone_number, "
            "COALESCE(is_active, TRUE) AS is_active, "
            "CASE WHEN is_admin THEN 'admin' ELSE 'user' END AS role "
            "FROM users ORDER BY user_id").fetchall()

def set_active(user_id, active):
    with _conn() as c:
        c.execute("UPDATE users SET is_active = %s WHERE user_id = %s", (active, user_id))
        