"use client";

import { FormEvent, useEffect, useState } from "react";
import { api } from "@/lib/api";
import SpectrumPicker from "@/components/SpectrumPicker";

export const CATEGORIES = ["Foundation", "Concealer", "Lipstick", "Blush"];
const UNDERTONES = ["warm", "cool", "neutral", "olive"];
const HEX = /^#[0-9A-F]{6}$/;

type Shade = {
  shade_name: string;
  shade_hex: string;
  lab_l: number | null;
  lab_a: number | null;
  lab_b: number | null;
  undertone: string | null;
};

type Product = {
  product_id: number;
  brand: string;
  name: string;
  category: string;
  product_type: string | null;
  buy_link: string | null;
  shades: Shade[];
};

const errorText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const withHash = (v: string) => (v.startsWith("#") ? v : `#${v}`).toUpperCase();

// The catalogue on the admin page's Products tab: find, edit and delete products (FR23, US20).
// `version` goes up when a product is added, so the list reloads. Styles are in page.tsx.
export default function AdminProducts({ version }: { version: number }) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [reloads, setReloads] = useState(0);
  const [search, setSearch] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [note, setNote] = useState<{ text: string; error?: boolean } | null>(null);

  useEffect(() => {
    let active = true;
    api<Product[]>("/admin/products", { auth: true })
      .then((list) => active && setProducts(list))
      .catch((e) => active && setNote({ text: errorText(e, "Could not load products"), error: true }));
    return () => {
      active = false;
    };
  }, [version, reloads]);

  const remove = async (p: Product) => {
    if (!confirm(`Delete ${p.brand} ${p.name} and all its shades? It is also removed from users' wardrobes. This can't be undone.`)) return;
    setNote(null);
    setDeletingId(p.product_id);
    try {
      await api(`/admin/products/${p.product_id}`, { method: "DELETE", auth: true });
      setProducts((list) => list && list.filter((x) => x.product_id !== p.product_id));
      setNote({ text: `${p.brand} ${p.name} deleted.` });
    } catch (e) {
      setNote({ text: errorText(e, "Could not delete the product"), error: true });
    } finally {
      setDeletingId(null);
    }
  };

  const saved = (name: string) => {
    setEditingId(null);
    setNote({ text: `${name} updated.` });
    setReloads((n) => n + 1); // the backend works out LAB values for changed colours
  };

  const q = search.trim().toLowerCase();
  const shown = products?.filter((p) => `${p.brand} ${p.name} ${p.category}`.toLowerCase().includes(q)) ?? [];

  return (
    <section className="ad-glass ad-list-card" aria-labelledby="ad-catalogue">
      <h2 className="ad-title" id="ad-catalogue">Catalogue</h2>
      <p className="ad-sub">
        {products ? `${products.length} ${products.length === 1 ? "product" : "products"}` : "Products already added"}
      </p>

      {note && <p className={`ad-note ${note.error ? "err" : "ok"}`} role={note.error ? "alert" : "status"}>{note.text}</p>}
      {!products && !note && <p className="ad-note info" role="status">Loading products...</p>}

      {products && products.length > 0 && (
        <input type="search" className="ad-input ad-search" placeholder="Search brand, name or category"
          aria-label="Search products" value={search} onChange={(e) => setSearch(e.target.value)} />
      )}
      {products && !shown.length && (
        <p className="ad-sub">{products.length ? "No products match your search." : "No products yet. Add the first one above."}</p>
      )}

      <ul className="ad-products">
        {shown.map((p) => (
          <li key={p.product_id}>
            {editingId === p.product_id ? (
              <EditProduct product={p} onSaved={saved} onCancel={() => setEditingId(null)} />
            ) : (
              <div className="ad-product">
                <div className="ad-product-text">
                  <strong>{p.brand} {p.name}</strong>
                  <span className="ad-product-meta">
                    {p.category} · {p.shades.length} {p.shades.length === 1 ? "shade" : "shades"}
                  </span>
                  <span className="ad-dots" aria-hidden="true">
                    {p.shades.slice(0, 12).map((s, i) => (
                      <span key={i} title={s.shade_name} style={{ backgroundColor: s.shade_hex }} />
                    ))}
                  </span>
                </div>
                <div className="ad-product-actions">
                  <button type="button" className="ad-small-btn" aria-label={`Edit ${p.brand} ${p.name}`}
                    disabled={editingId !== null || deletingId !== null}
                    onClick={() => { setNote(null); setEditingId(p.product_id); }}>Edit</button>
                  <button type="button" className="ad-delete" aria-label={`Delete ${p.brand} ${p.name}`}
                    disabled={editingId !== null || deletingId !== null} onClick={() => remove(p)}>
                    {deletingId === p.product_id ? "Deleting..." : "Delete"}
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function EditProduct({ product, onSaved, onCancel }: {
  product: Product;
  onSaved: (name: string) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    brand: product.brand,
    name: product.name,
    category: product.category,
    product_type: product.product_type ?? "",
    buy_link: product.buy_link ?? "",
  });
  const [shades, setShades] = useState(() => product.shades.map((s, key) => ({ ...s, key })));
  const [nextKey, setNextKey] = useState(product.shades.length);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Keep a category the Add form doesn't offer (e.g. clothing) instead of silently changing it
  const categories = CATEGORIES.includes(product.category) ? CATEGORIES : [product.category, ...CATEGORIES];

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: e.target.value });

  const changeShade = (key: number, change: Partial<Shade>) =>
    setShades((list) => list.map((s) => (s.key === key ? { ...s, ...change } : s)));
  // A new colour needs new LAB values: send none and the backend calculates them from the hex
  const changeHex = (key: number, hex: string) =>
    changeShade(key, { shade_hex: hex, lab_l: null, lab_a: null, lab_b: null });

  const addShade = () => {
    setShades((list) => [...list, {
      key: nextKey, shade_name: "", shade_hex: "#E3B98F", lab_l: null, lab_a: null, lab_b: null, undertone: null,
    }]);
    setNextKey(nextKey + 1);
  };

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const bad = shades.find((s) => !HEX.test(s.shade_hex.toUpperCase()));
    if (bad) return setError(`Enter a valid 6-digit hex code for ${bad.shade_name || "the new shade"} (e.g. #E3B98F).`);
    setError("");
    setSaving(true);
    try {
      await api(`/admin/products/${product.product_id}`, {
        method: "PUT",
        auth: true,
        body: {
          brand: form.brand.trim(),
          name: form.name.trim(),
          category: form.category,
          product_type: form.product_type.trim(),
          buy_link: form.buy_link.trim() || null,
          shades: shades.map((s) => ({
            shade_name: s.shade_name.trim(),
            shade_hex: s.shade_hex.toUpperCase(),
            lab_l: s.lab_l,
            lab_a: s.lab_a,
            lab_b: s.lab_b,
            undertone: s.undertone,
          })),
        },
      });
      onSaved(`${form.brand.trim()} ${form.name.trim()}`);
    } catch (err) {
      setError(errorText(err, "Could not save the product"));
      setSaving(false);
    }
  };

  return (
    <form className="ad-edit" onSubmit={save} aria-label={`Edit ${product.brand} ${product.name}`}>
      <div className="ad-edit-grid">
        <label className="ad-field">
          <span className="ad-label">Brand</span>
          <input className="ad-input" required value={form.brand} onChange={set("brand")} />
        </label>
        <label className="ad-field">
          <span className="ad-label">Product name</span>
          <input className="ad-input" required value={form.name} onChange={set("name")} />
        </label>
        <label className="ad-field">
          <span className="ad-label">Category</span>
          <select className="ad-input" value={form.category} onChange={set("category")}>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        <label className="ad-field">
          <span className="ad-label">Product type</span>
          <input className="ad-input" placeholder="e.g. Liquid" value={form.product_type} onChange={set("product_type")} />
        </label>
        <label className="ad-field ad-edit-wide">
          <span className="ad-label">Buy link</span>
          <input type="url" className="ad-input" placeholder="https://..." value={form.buy_link} onChange={set("buy_link")} />
        </label>
      </div>

      <p className="ad-label">Shades</p>
      {shades.map((s, i) => (
        <div key={s.key} className="ad-shade" role="group" aria-label={`Shade ${i + 1}`}>
          <SpectrumPicker value={s.shade_hex} onChange={(hex) => changeHex(s.key, hex)} fallback="#E3B98F"
            label={`Pick the colour for shade ${i + 1}`} />
          <input className="ad-input ad-shade-name" required placeholder="Shade name" aria-label="Shade name"
            value={s.shade_name} onChange={(e) => changeShade(s.key, { shade_name: e.target.value })} />
          <input className="ad-input ad-shade-hex" required maxLength={7} spellCheck={false} aria-label="Hex code"
            value={s.shade_hex} onChange={(e) => changeHex(s.key, withHash(e.target.value.trim()))} />
          <select className="ad-input ad-shade-tone" aria-label="Undertone" value={s.undertone ?? ""}
            onChange={(e) => changeShade(s.key, { undertone: e.target.value || null })}>
            <option value="">No undertone</option>
            {(s.undertone && !UNDERTONES.includes(s.undertone) ? [s.undertone, ...UNDERTONES] : UNDERTONES)
              .map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
          <button type="button" className="ad-small-btn" disabled={shades.length === 1}
            title={shades.length === 1 ? "A product needs at least one shade" : undefined}
            aria-label={`Remove shade ${s.shade_name || i + 1}`}
            onClick={() => setShades((list) => list.filter((x) => x.key !== s.key))}>Remove</button>
        </div>
      ))}
      <div><button type="button" className="ad-small-btn" onClick={addShade}>Add a shade</button></div>

      {error && <p className="ad-note err" role="alert">{error}</p>}
      <div className="ad-edit-actions">
        <button type="submit" className="ad-submit ad-edit-save" disabled={saving}>{saving ? "Saving..." : "Save"}</button>
        <button type="button" className="ad-small-btn" onClick={onCancel} disabled={saving}>Cancel</button>
      </div>
    </form>
  );
}
