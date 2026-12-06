"""Database side of the wardrobe (US14).

- The clothing catalogue is the admin's `products` table, filtered to clothing categories,
  with each product's `product_shades` as the colours it comes in.
- `wardrobe_items` holds what each user added to their own wardrobe. An item either points
  at a catalogue product (product_id) or is the user's own piece (name + category + colour).
"""
import os
import psycopg
from psycopg.rows import dict_row

# Product categories that count as clothing. Add these to CATEGORIES in
# frontend/app/admin/page.tsx so the admin can add clothes with the existing form.
CLOTHING_CATEGORIES = ("Top", "Bottom", "Dress", "Outerwear", "Accessory")


def _conn():
    url = os.getenv("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set")
    return psycopg.connect(url, row_factory=dict_row)


def init_wardrobe():
    with _conn() as c:
        c.execute("""
            CREATE TABLE IF NOT EXISTS wardrobe_items (
                item_id SERIAL PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
                product_id INTEGER REFERENCES products(product_id) ON DELETE CASCADE,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                colour_name TEXT,
                colour_hex TEXT NOT NULL,
                added_at TIMESTAMP NOT NULL DEFAULT now()
            )""")
        c.execute("CREATE INDEX IF NOT EXISTS wardrobe_items_user_idx ON wardrobe_items (user_id)")


def get_catalogue(category=None):
    """Clothing products with the colours each one comes in."""
    cats = [category] if category else list(CLOTHING_CATEGORIES)
    with _conn() as c:
        products = c.execute(
            """SELECT product_id, brand, name, category, product_type, buy_link
               FROM products
               WHERE lower(category) = ANY(%s)
               ORDER BY category, brand, name""",
            ([x.lower() for x in cats],),
        ).fetchall()
        if not products:
            return []
        shades = c.execute(
            """SELECT product_id, shade_name, shade_hex
               FROM product_shades WHERE product_id = ANY(%s)
               ORDER BY shade_name""",
            ([p["product_id"] for p in products],),
        ).fetchall()
    by_product = {}
    for s in shades:
        by_product.setdefault(s["product_id"], []).append(
            {"name": s["shade_name"], "hex": s["shade_hex"]}
        )
    for p in products:
        p["colours"] = by_product.get(p["product_id"], [])
    return products


def get_product(product_id):
    with _conn() as c:
        return c.execute(
            "SELECT product_id, name, category FROM products WHERE product_id = %s",
            (product_id,),
        ).fetchone()


_COLS = "item_id, product_id, name, category, colour_name, colour_hex, added_at"


def list_items(user_id):
    with _conn() as c:
        return c.execute(
            f"SELECT {_COLS} FROM wardrobe_items WHERE user_id = %s ORDER BY added_at DESC",
            (user_id,),
        ).fetchall()


def add_item(user_id, item):
    with _conn() as c:
        return c.execute(
            f"""INSERT INTO wardrobe_items
                    (user_id, product_id, name, category, colour_name, colour_hex)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING {_COLS}""",
            (user_id, item["product_id"], item["name"], item["category"],
             item["colour_name"], item["colour_hex"]),
        ).fetchone()


def delete_item(user_id, item_id):
    """True if the item existed and belonged to this user."""
    with _conn() as c:
        cur = c.execute(
            "DELETE FROM wardrobe_items WHERE item_id = %s AND user_id = %s",
            (item_id, user_id),
        )
        return cur.rowcount > 0
