"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ApiError, clearSession, getToken } from "@/lib/api";
import { tryOnHref } from "@/lib/tryOnLink";
import { CatalogueProduct, WardrobeItem, wardrobeApi } from "@/lib/wardrobe";
import AppShell from "@/components/AppShell";
import "../dashboard/dashboard.css";
import { garmentOf } from "@/lib/garments";
import Garment from "../outfits/Garment";
import "./wardrobe.css";

type Load = "loading" | "ready" | "offline";
const HEX = /^#[0-9A-Fa-f]{6}$/;

// Wardrobe (US14): browse the clothing catalogue, add pieces in a colour, and see "My wardrobe".
export default function WardrobePage() {
  const [load, setLoad] = useState<Load>("loading");
  const [categories, setCategories] = useState<string[]>([]);
  const [filter, setFilter] = useState("All");
  const [catalogue, setCatalogue] = useState<CatalogueProduct[]>([]);
  const [items, setItems] = useState<WardrobeItem[]>([]);
  const [picked, setPicked] = useState<Record<number, number>>({}); // product_id -> colour index
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  // "Add my own piece" form
  const [own, setOwn] = useState({ name: "", category: "", colour_name: "", colour_hex: "#C8A27A" });

  const handleError = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) {
      clearSession();
      window.location.replace("/login");
      return;
    }
    setMessage({ text: err instanceof Error ? err.message : "Something went wrong", error: true });
  }, []);

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login");
      return;
    }
    Promise.all([wardrobeApi.categories(), wardrobeApi.catalogue(), wardrobeApi.list()])
      .then(([cats, products, mine]) => {
        setCategories(cats);
        setOwn((o) => ({ ...o, category: cats[0] || "" }));
        setCatalogue(products);
        setItems(mine);
        setLoad("ready");
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) return handleError(err);
        setLoad("offline");
      });
  }, [handleError]);

  const shown = useMemo(
    () => (filter === "All" ? catalogue : catalogue.filter((p) => p.category.toLowerCase() === filter.toLowerCase())),
    [catalogue, filter]
  );

  const inWardrobe = (productId: number, hex: string) =>
    items.some((i) => i.product_id === productId && i.colour_hex.toUpperCase() === hex.toUpperCase());

  const addFromCatalogue = async (p: CatalogueProduct) => {
    const colour = p.colours[picked[p.product_id] ?? 0];
    if (!colour) return;
    setBusy(true);
    setMessage(null);
    try {
      const item = await wardrobeApi.add({
        product_id: p.product_id,
        colour_name: colour.name,
        colour_hex: colour.hex,
      });
      setItems((prev) => [item, ...prev]);
      setMessage({ text: `Added ${p.name} in ${colour.name} to your wardrobe.` });
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  const addOwn = async (e: FormEvent) => {
    e.preventDefault();
    if (!own.name.trim()) return setMessage({ text: "Give your piece a name.", error: true });
    if (!HEX.test(own.colour_hex)) return setMessage({ text: "Pick a colour.", error: true });
    setBusy(true);
    setMessage(null);
    try {
      const item = await wardrobeApi.add({
        name: own.name.trim(),
        category: own.category,
        colour_name: own.colour_name.trim() || undefined,
        colour_hex: own.colour_hex,
      });
      setItems((prev) => [item, ...prev]);
      setOwn((o) => ({ ...o, name: "", colour_name: "" }));
      setMessage({ text: `Added ${item.name} to your wardrobe.` });
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (item: WardrobeItem) => {
    setBusy(true);
    setMessage(null);
    try {
      await wardrobeApi.remove(item.item_id);
      setItems((prev) => prev.filter((i) => i.item_id !== item.item_id));
      setMessage({ text: `Removed ${item.name}.` });
    } catch (err) {
      handleError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <AppShell current="/wardrobe">
        <section className="app-card db-hero">
          <div>
            <h1 className="app-h1">Wardrobe</h1>
            <p className="app-muted">Browse clothes, pick a colour, and build your own wardrobe.</p>
          </div>
          <Link href="/preview" className="wd-tryon">Try colours on my photo</Link>
        </section>

        {load === "loading" && <p className="app-card app-pad app-muted" role="status">Loading the wardrobe…</p>}
        {load === "offline" && (
          <p className="app-card app-pad app-error" role="alert">
            Can&apos;t reach the server right now. Try again in a moment.
          </p>
        )}

        {message && (
          <p className={`app-card app-pad ${message.error ? "app-error" : "wd-ok"}`} role={message.error ? "alert" : "status"}>
            {message.text}
          </p>
        )}

        {load === "ready" && (
          <>
            {/* My wardrobe */}
            <section className="app-card app-pad" aria-labelledby="wd-mine">
              <div className="app-row">
                <p className="app-label" id="wd-mine">My wardrobe</p>
                <span className="app-muted app-small">
                  {items.length} {items.length === 1 ? "piece" : "pieces"}
                  {items.length > 0 && <> · <Link href="/outfits" className="app-link">Build an outfit</Link></>}
                </span>
              </div>
              {items.length ? (
                <ul className="wd-mine">
                  {items.map((i) => (
                    <li key={i.item_id} className="wd-mine-item">
                      <span className="wd-thumb" aria-hidden="true">
                        {(() => {
                          const g = garmentOf(`${i.name} ${i.colour_name ?? ""}`, i.category);
                          return <Garment kind={g.kind} hex={i.colour_hex} denim={g.denim} stripes={g.stripes} />;
                        })()}
                      </span>
                      <div className="wd-mine-text">
                        <strong>{i.name}</strong>
                        <span className="app-muted app-small">
                          {i.category}
                          {i.colour_name ? ` · ${i.colour_name}` : ""}
                        </span>
                      </div>
                      <Link
                        className="wd-remove"
                        href={tryOnHref({
                          kind: "clothes", hex: i.colour_hex, name: i.colour_name ? `${i.name} (${i.colour_name})` : i.name,
                        })}
                      >
                        Try on
                      </Link>
                      <button
                        type="button"
                        className="wd-remove"
                        onClick={() => remove(i)}
                        disabled={busy}
                        aria-label={`Remove ${i.name} from wardrobe`}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="app-muted">Nothing here yet. Add pieces from the catalogue below, or add your own.</p>
              )}
            </section>

            {/* Catalogue */}
            <section className="app-card app-pad" aria-labelledby="wd-cat">
              <p className="app-label" id="wd-cat">Clothing catalogue</p>
              <div className="wd-filters" role="group" aria-label="Filter by category">
                {["All", ...categories].map((c) => (
                  <button
                    key={c}
                    type="button"
                    className="wd-filter"
                    aria-pressed={filter === c}
                    onClick={() => setFilter(c)}
                  >
                    {c}
                  </button>
                ))}
              </div>

              {shown.length ? (
                <ul className="wd-grid">
                  {shown.map((p) => {
                    const idx = picked[p.product_id] ?? 0;
                    const colour = p.colours[idx];
                    const owned = colour ? inWardrobe(p.product_id, colour.hex) : false;
                    return (
                      <li key={p.product_id} className="wd-product">
                        <div
                          className="wd-preview"
                          style={{ backgroundColor: colour?.hex || "var(--hm-skeleton)" }}
                          aria-hidden="true"
                        />
                        <p className="app-muted app-small wd-brand">{p.brand} · {p.category}</p>
                        <h3 className="app-h3">{p.name}</h3>
                        {p.colours.length ? (
                          <div className="wd-colours" role="radiogroup" aria-label={`Colours for ${p.name}`}>
                            {p.colours.map((c, ci) => (
                              <button
                                key={`${c.hex}-${ci}`}
                                type="button"
                                role="radio"
                                aria-checked={ci === idx}
                                aria-label={c.name}
                                title={c.name}
                                className="wd-colour"
                                style={{ backgroundColor: c.hex }}
                                onClick={() => setPicked((prev) => ({ ...prev, [p.product_id]: ci }))}
                              />
                            ))}
                          </div>
                        ) : (
                          <p className="app-muted app-small">No colours listed yet.</p>
                        )}
                        {colour && <p className="app-small wd-colour-name">{colour.name}</p>}
                        <div className="wd-actions">
                          <button
                            type="button"
                            className="wd-add"
                            onClick={() => addFromCatalogue(p)}
                            disabled={busy || !colour || owned}
                          >
                            {owned ? "In your wardrobe" : "Add to wardrobe"}
                          </button>
                          {p.buy_link && (
                            <a className="app-link wd-buy" href={p.buy_link} target="_blank" rel="noopener noreferrer">
                              Buy
                            </a>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="app-muted">
                  {catalogue.length
                    ? "No clothes in this category yet."
                    : "The catalogue is empty for now. You can still add your own pieces below."}
                </p>
              )}
            </section>

            {/* Own piece */}
            <section className="app-card app-pad" aria-labelledby="wd-own">
              <p className="app-label" id="wd-own">Add my own piece</p>
              <form className="wd-form" onSubmit={addOwn}>
                <label className="wd-field">
                  <span>Name</span>
                  <input
                    className="wd-input"
                    value={own.name}
                    maxLength={120}
                    placeholder="e.g. Denim jacket, White sneakers, Gold hoops"
                    onChange={(e) => setOwn({ ...own, name: e.target.value })}
                    required
                  />
                </label>
                <label className="wd-field">
                  <span>Category</span>
                  <select
                    className="wd-input"
                    value={own.category}
                    onChange={(e) => setOwn({ ...own, category: e.target.value })}
                  >
                    {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </label>
                <label className="wd-field">
                  <span>Colour</span>
                  <input
                    type="color"
                    className="wd-input wd-color-input"
                    value={own.colour_hex}
                    onChange={(e) => setOwn({ ...own, colour_hex: e.target.value.toUpperCase() })}
                  />
                </label>
                <label className="wd-field">
                  <span>Colour name (optional)</span>
                  <input
                    className="wd-input"
                    value={own.colour_name}
                    maxLength={60}
                    placeholder="e.g. Camel"
                    onChange={(e) => setOwn({ ...own, colour_name: e.target.value })}
                  />
                </label>
                <button type="submit" className="wd-add wd-submit" disabled={busy}>Add to wardrobe</button>
              </form>
            </section>
          </>
        )}
      </AppShell>
  );
}
