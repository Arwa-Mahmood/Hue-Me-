from fastapi import APIRouter, HTTPException
from admin_backend.main import ProductCreate      # reuse P3's schema, read-only
from admin_backend.database import get_db_connection

router = APIRouter(prefix="/admin/products", tags=["admin-products"])


@router.get("")
def list_products():
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            "SELECT product_id, brand, name, category, product_type, buy_link "
            "FROM products ORDER BY product_id")
        cols = [d[0] for d in cursor.description]
        products = [dict(zip(cols, r)) for r in cursor.fetchall()]
        by_id = {p["product_id"]: p for p in products}
        for p in products:
            p["shades"] = []
        cursor.execute(
            "SELECT product_id, shade_name, shade_hex, lab_l, lab_a, lab_b, undertone "
            "FROM product_shades ORDER BY product_id")
        scols = [d[0] for d in cursor.description]
        for r in cursor.fetchall():
            s = dict(zip(scols, r))
            by_id[s.pop("product_id")]["shades"].append(s)
        return products
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()


@router.put("/{product_id}")
def update_product(product_id: int, product: ProductCreate):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute(
            """UPDATE products SET brand=%s, name=%s, category=%s,
               product_type=%s, buy_link=%s WHERE product_id=%s""",
            (product.brand, product.name, product.category,
             product.product_type, product.buy_link, product_id))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Product not found")

        cursor.execute("DELETE FROM product_shades WHERE product_id = %s", (product_id,))
        for shade in product.shades:
            cursor.execute(
                """INSERT INTO product_shades
                   (product_id, shade_name, shade_hex, lab_l, lab_a, lab_b, undertone)
                   VALUES (%s, %s, %s, %s, %s, %s, %s);""",
                (product_id, shade.shade_name, shade.shade_hex,
                 shade.lab_l, shade.lab_a, shade.lab_b, shade.undertone))
        conn.commit()
        return {"message": "Product updated", "product_id": product_id}
    except HTTPException:
        conn.rollback()
        raise
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()


@router.delete("/{product_id}")
def delete_product(product_id: int):
    conn = get_db_connection()
    cursor = conn.cursor()
    try:
        cursor.execute("DELETE FROM product_shades WHERE product_id = %s", (product_id,))
        cursor.execute("DELETE FROM products WHERE product_id = %s", (product_id,))
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Product not found")
        conn.commit()
        return {"message": "Product deleted"}
    except HTTPException:
        conn.rollback()
        raise
    except Exception as e:
        conn.rollback()
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cursor.close()
        conn.close()