"use client";
import { useEffect, useRef, useState } from "react";
import { API_URL, ApiError, auth, clearSession, getToken } from "@/lib/api";
import SpectrumPicker from "@/components/SpectrumPicker";
import AdminProducts, { CATEGORIES } from "./AdminProducts";
import AdminUsers from "./AdminUsers";

const HEX = /^#[0-9A-Fa-f]{6}$/;

export default function AdminPage() {
  // Integration: only logged-in admins can use this page
  const [allowed, setAllowed] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [tab, setTab] = useState<"products" | "users">("products");
  useEffect(() => {
    if (!getToken()) return window.location.replace("/login");
    auth.me()
      .then((me) => {
        if (me.role !== "admin") return window.location.replace("/dashboard");
        setAdminEmail(me.email);
        setAllowed(true);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) window.location.replace("/login");
      });
  }, []);

  const [formData, setFormData] = useState({
    brand: "",
    name: "",
    category: "Foundation",
    product_type: "Liquid",
    buy_link: "",
    shade_name: "",
    shade_hex: "#E3B98F", // Beige default
    undertone: "warm",
  });

  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [added, setAdded] = useState(0); // products added on this visit: reloads the catalogue

  // Settings menu (top right)
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenuOpen(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menuOpen]);

  const handleLogout = () => {
    clearSession();
    window.location.replace("/login");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!HEX.test(formData.shade_hex)) {
      setMessage("❌ Enter a valid 6-digit hex code (e.g. #E3B98F).");
      return;
    }
    setMessage("Adding product...");
    setSubmitting(true);

    const payload = {
      brand: formData.brand,
      name: formData.name,
      category: formData.category,
      product_type: formData.product_type,
      buy_link: formData.buy_link,
      shades: [
        {
          shade_name: formData.shade_name,
          shade_hex: formData.shade_hex.toUpperCase(),
          lab_l: 0,
          lab_a: 0,
          lab_b: 0,
          undertone: formData.undertone,
        },
      ],
    };

    try {
      const response = await fetch(`${API_URL}/admin/products`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        setMessage("✅ Product added to Railway database!");
        setAdded((n) => n + 1);
      } else {
        setMessage(
          response.status === 401 || response.status === 403
            ? "❌ Your admin session has expired. Please log in again."
            : "❌ Error adding product. Check backend console."
        );
      }
    } catch {
      setMessage("❌ Could not connect to backend.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!allowed) return null;

  const set = (key: keyof typeof formData) => (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => setFormData({ ...formData, [key]: e.target.value });

  const previewHex = HEX.test(formData.shade_hex) ? formData.shade_hex : "#E3B98F";
  const buyHref = /^https?:\/\/\S+\.\S+/.test(formData.buy_link) ? formData.buy_link : "";
  const status = message.startsWith("✅") ? "ok" : message.startsWith("❌") ? "err" : "info";
  const cleanMessage = message.replace(/^(✅|❌)\s*/, "");

  return (
    <div className="ad-page">
      <style>{AD_STYLES}</style>

      <header className="ad-topbar">
        <div className="ad-brand">
          <span className="ad-logo">Hue&amp;Me</span>
          <span className="ad-badge">Admin</span>
        </div>
        <div className="ad-actions" ref={menuRef}>
          <span className="ad-avatar" title={adminEmail} aria-label={`Signed in as ${adminEmail}`}>
            {(adminEmail || "A").charAt(0).toUpperCase()}
          </span>
          <button
            type="button"
            className="ad-icon-btn"
            aria-label="Settings"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
          {menuOpen && (
            <div className="ad-menu" role="menu">
              <p className="ad-menu-email">{adminEmail}</p>
              <button type="button" role="menuitem" onClick={handleLogout}>
                Log out
              </button>
            </div>
          )}
        </div>
      </header>

      <nav className="ad-tabs" aria-label="Admin sections">
        <button type="button" className="ad-tab" aria-current={tab === "products" ? "page" : undefined}
          onClick={() => setTab("products")}>Products</button>
        <button type="button" className="ad-tab" aria-current={tab === "users" ? "page" : undefined}
          onClick={() => setTab("users")}>Users</button>
      </nav>

      {tab === "users" ? (
      <main className="ad-layout ad-layout-single">
        <AdminUsers />
      </main>
      ) : (
      <main>
      <div className="ad-layout">
        {/* Form */}
        <section className="ad-glass ad-form-card">
          <h1 className="ad-title">Add Product</h1>
          <p className="ad-sub">Add a product and its shade to the catalogue</p>

          <form onSubmit={handleSubmit} className="ad-form">
            <label className="ad-field">
              <span className="ad-label">Brand</span>
              <input type="text" placeholder="Brand" required className="ad-input"
                value={formData.brand} onChange={set("brand")} />
            </label>

            <label className="ad-field">
              <span className="ad-label">Product name</span>
              <input type="text" placeholder="Product Name" required className="ad-input"
                value={formData.name} onChange={set("name")} />
            </label>

            <label className="ad-field">
              <span className="ad-label">Category</span>
              <span className="ad-select">
                <select className="ad-input" value={formData.category} onChange={set("category")}>
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </span>
            </label>

            <label className="ad-field">
              <span className="ad-label">Shade name</span>
              <input type="text" placeholder="Shade Name (e.g. 220 Natural Beige)" required className="ad-input"
                value={formData.shade_name} onChange={set("shade_name")} />
            </label>

            <div className="ad-field">
              <span className="ad-label" id="shade-colour-label">Shade colour</span>
              <div className="ad-colour-row">
                <SpectrumPicker
                  value={formData.shade_hex}
                  onChange={(hex) => setFormData({ ...formData, shade_hex: hex })}
                  fallback="#E3B98F"
                  label="Pick the shade colour on the spectrum"
                />
                <input type="text" className="ad-input ad-hex" aria-labelledby="shade-colour-label"
                  value={formData.shade_hex} maxLength={7} spellCheck={false}
                  onChange={(e) => {
                    const v = e.target.value.trim();
                    setFormData({ ...formData, shade_hex: (v.startsWith("#") ? v : `#${v}`).toUpperCase() });
                  }} />
              </div>
            </div>

            <label className="ad-field">
              <span className="ad-label">Buy link</span>
              <span className="ad-icon-input">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                  <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                </svg>
                <input type="url" placeholder="Buy Link (https://...)" className="ad-input" inputMode="url"
                  value={formData.buy_link} onChange={set("buy_link")} />
              </span>
            </label>

            {message && <p className={`ad-note ${status}`} role="status">{cleanMessage}</p>}

            <button type="submit" className="ad-submit" disabled={submitting}>
              {submitting ? "Adding..." : "Add Product"}
            </button>
          </form>
        </section>

        {/* Live preview */}
        <aside className="ad-glass ad-preview-card" aria-label="Preview">
          <p className="ad-label ad-preview-label">Preview</p>
          <div className="ad-preview">
            <div className="ad-sphere" style={{ backgroundColor: previewHex }} />
            <div className="ad-preview-text">
              {formData.brand ? <p className="ad-p-brand">{formData.brand}</p> : <span className="ad-skel" style={{ width: "55%" }} />}
              {formData.name ? <p className="ad-p-name">{formData.name}</p> : <span className="ad-skel" style={{ width: "100%" }} />}
              {formData.shade_name ? <p className="ad-p-shade">{formData.shade_name} · {previewHex}</p> : <span className="ad-skel" style={{ width: "70%" }} />}
            </div>
            <div className="ad-preview-foot">
              <span className="ad-chip">{formData.category}</span>
              {buyHref ? (
                <a className="ad-buy" href={buyHref} target="_blank" rel="noopener noreferrer">Buy</a>
              ) : (
                <span className="ad-buy disabled" title="Add a buy link to enable">Buy</span>
              )}
            </div>
          </div>
        </aside>
      </div>
      {/* Its own block, so the sticky preview stops above it instead of sliding underneath */}
      <div className="ad-layout ad-layout-single">
        <AdminProducts version={added} />
      </div>
      </main>
      )}
    </div>
  );
}

const AD_STYLES = `
  .ad-page {
    min-height: 100vh;
    min-height: 100dvh;
    color: var(--hm-ink);
    font-family: var(--font-inter), system-ui, -apple-system, "Segoe UI", sans-serif;
    font-size: 16px;
    line-height: 1.45;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    background: var(--hm-page-bg) center / cover no-repeat fixed;
    background-image: var(--hm-page-image);
    padding-bottom: 64px;
  }
  @media (max-width: 700px) {
    .ad-page { background-image: var(--hm-page-image-small); background-attachment: scroll; }
  }
  .ad-page *, .ad-page *::before, .ad-page *::after { box-sizing: border-box; }
  .ad-page :where(button, input, select) { font: inherit; color: inherit; }
  .ad-page :where(button) { cursor: pointer; }
  .ad-page :focus-visible { outline: 2px solid var(--hm-focus); outline-offset: 2px; }

  /* Top bar */
  .ad-topbar {
    display: flex; align-items: center; justify-content: space-between; gap: 16px;
    padding: 12px 40px;
    background: var(--hm-bar);
    border-bottom: 1px solid var(--hm-bar-line);
  }
  .ad-brand { display: flex; align-items: center; gap: 14px; }
  .ad-logo { font-family: var(--font-young-serif), Georgia, serif; font-size: 30px; line-height: 1; }
  .ad-badge {
    padding: 4px 12px; border-radius: 999px; background: var(--hm-badge); color: var(--hm-on-badge);
    font-size: 14px; font-weight: 500;
  }
  .ad-actions { position: relative; display: flex; align-items: center; gap: 14px; }
  .ad-avatar {
    width: 38px; height: 38px; border-radius: 50%; display: grid; place-items: center;
    background: var(--hm-avatar);
    border: 2px solid var(--hm-raised); box-shadow: var(--hm-avatar-shadow);
    font-family: var(--font-young-serif), Georgia, serif; font-size: 17px;
  }
  .ad-icon-btn {
    width: 44px; height: 44px; display: grid; place-items: center;
    border: 0; border-radius: 12px; background: transparent;
  }
  .ad-icon-btn:hover { background: var(--hm-surface-soft); }
  .ad-icon-btn svg { width: 22px; height: 22px; fill: none; stroke: var(--hm-ink); stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .ad-menu {
    position: absolute; right: 0; top: calc(100% + 8px); z-index: 10; min-width: 220px;
    padding: 8px; border-radius: 16px;
    background: var(--hm-popover); border: 1px solid var(--hm-field-line);
    box-shadow: var(--hm-popover-shadow);
  }
  .ad-menu-email { margin: 6px 10px 8px; font-size: 13px; color: var(--hm-muted); overflow-wrap: anywhere; }
  .ad-menu button {
    width: 100%; height: 42px; padding: 0 10px; border: 0; border-radius: 10px;
    background: none; text-align: left; color: var(--hm-link);
  }
  .ad-menu button:hover { background: var(--hm-hover); }

  /* Products / Users tabs */
  .ad-tabs { display: flex; gap: 8px; max-width: 960px; margin: 0 auto; padding: 24px 24px 0; }
  .ad-tab {
    height: 44px; padding: 0 20px; border-radius: 999px;
    background: var(--hm-surface-soft); border: 1px solid var(--hm-field-line); font-size: 15px;
  }
  .ad-tab:hover { background: var(--hm-hover); }
  .ad-tab[aria-current] { background: var(--hm-badge); border-color: var(--hm-badge); color: var(--hm-on-badge); }

  /* Layout */
  .ad-layout {
    max-width: 960px; margin: 0 auto; padding: 40px 24px 0;
    display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(0, 1fr); gap: 22px; align-items: start;
  }

  .ad-layout.ad-layout-single { grid-template-columns: minmax(0, 1fr); max-width: 960px; }

  /* Catalogue: every product, with edit and delete */
  .ad-list-card { min-width: 0; padding: 32px 34px 30px; }
  .ad-list-card > .ad-note, .ad-search { margin-top: 20px; }
  .ad-products { list-style: none; margin: 12px 0 0; padding: 0; }
  .ad-products > li + li { border-top: 1px solid var(--hm-field-line); }
  .ad-product { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 0; }
  .ad-product-text { display: flex; flex-direction: column; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
  .ad-product-text strong { font-weight: 600; }
  .ad-product-meta { font-size: 14px; color: var(--hm-muted); }
  .ad-dots { display: flex; flex-wrap: wrap; gap: 5px; }
  .ad-dots span { width: 16px; height: 16px; border-radius: 50%; box-shadow: inset 0 0 0 1px var(--hm-swatch-inset); }
  .ad-product-actions, .ad-edit-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
  .ad-small-btn {
    height: 36px; padding: 0 14px; border-radius: 999px;
    background: transparent; border: 1px solid var(--hm-field-line);
  }
  .ad-small-btn:hover:not(:disabled) { background: var(--hm-hover); }
  .ad-small-btn:disabled { opacity: .5; cursor: not-allowed; }
  .ad-edit { display: flex; flex-direction: column; gap: 16px; padding: 20px 0; }
  .ad-edit-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .ad-edit-wide { grid-column: 1 / -1; }
  .ad-shade { display: grid; grid-template-columns: auto minmax(0, 1fr) 112px 150px auto; gap: 10px; align-items: center; }
  .ad-submit.ad-edit-save { height: 44px; margin: 0; padding: 0 28px; font-size: 16px; }

  /* Users list */
  .ad-users-card { padding: 32px 34px 30px; }
  .ad-users-card .ad-note { margin-top: 20px; }
  .ad-table-wrap { margin-top: 20px; overflow-x: auto; }
  .ad-table { width: 100%; border-collapse: collapse; font-size: 15px; }
  .ad-table th, .ad-table td { padding: 12px; text-align: left; border-bottom: 1px solid var(--hm-field-line); }
  .ad-table th { font-size: 13px; font-weight: 500; color: var(--hm-muted); }
  .ad-table tbody tr:last-child td { border-bottom: 0; }
  .ad-delete {
    height: 36px; padding: 0 14px; border-radius: 999px;
    background: transparent; border: 1px solid var(--hm-error-line);
  }
  .ad-page .ad-delete { color: var(--hm-error); }
  .ad-delete:hover:not(:disabled) { background: var(--hm-error-bg); }
  .ad-delete:disabled { opacity: .65; cursor: wait; }

  /* Frosted glass (from your snippet: blur 14px + saturate 160%, white edge, inner highlight, shadow),
     tuned for our light background. The blur sits on ::before, behind the content, so the text
     itself is not drawn inside the blurred layer and stays crisp. */
  .ad-glass {
    position: relative; isolation: isolate;
    border-radius: 22px;
    background: var(--hm-surface);
    border: 1px solid var(--hm-surface-line);
    box-shadow: var(--hm-surface-shadow);
  }
  .ad-glass::before {
    content: ""; position: absolute; inset: 0; z-index: -1; border-radius: inherit; pointer-events: none;
    -webkit-backdrop-filter: var(--hm-surface-blur);
    backdrop-filter: var(--hm-surface-blur);
  }
  .ad-form-card { padding: 32px 34px 30px; z-index: 2; } /* above the preview, so an open picker is never covered */
  .ad-title { margin: 0; font-family: var(--font-young-serif), Georgia, serif; font-weight: 400; font-size: 36px; line-height: 1.1; }
  .ad-sub { margin: 8px 0 0; font-size: 15px; color: var(--hm-muted); }

  .ad-form { display: flex; flex-direction: column; gap: 18px; margin-top: 26px; }
  .ad-field { display: flex; flex-direction: column; gap: 8px; }
  .ad-label {
    margin: 0; font-size: 12px; font-weight: 500; letter-spacing: 0.16em;
    text-transform: uppercase; color: var(--hm-soft-ink);
  }
  .ad-input {
    width: 100%; height: 46px; padding: 0 16px;
    background: var(--hm-field); border: 1px solid var(--hm-field-line); border-radius: 12px;
    font-size: 16px; color: var(--hm-ink); outline: none;
    transition: border-color .15s, box-shadow .15s, background .15s;
  }
  .ad-input::placeholder { color: var(--hm-placeholder); }
  .ad-input:focus { background: var(--hm-field-focus); border-color: var(--hm-accent); box-shadow: 0 0 0 3px var(--hm-focus-ring); }

  .ad-select { position: relative; display: block; }
  .ad-select select { appearance: none; -webkit-appearance: none; padding-right: 44px; cursor: pointer; }
  .ad-select svg, .ad-icon-input svg { position: absolute; top: 50%; transform: translateY(-50%); pointer-events: none; }
  .ad-select svg { right: 16px; width: 18px; height: 18px; fill: none; stroke: var(--hm-ink); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

  .ad-colour-row { display: flex; gap: 10px; }
  /* Spectrum picker styles are shared, in app/globals.css ("Spectrum picker") */
  .ad-hex { font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }

  .ad-icon-input { position: relative; display: block; }
  .ad-icon-input svg { left: 16px; width: 18px; height: 18px; fill: none; stroke: var(--hm-ink); stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
  .ad-icon-input .ad-input { padding-left: 44px; }

  .ad-note { margin: 0; padding: 10px 14px; border-radius: 12px; font-size: 14px; }
  .ad-note.ok { color: var(--hm-success); background: var(--hm-success-bg); border: 1px solid var(--hm-success-line); }
  .ad-note.err { color: var(--hm-error); background: var(--hm-error-bg); border: 1px solid var(--hm-error-line); }
  .ad-note.info { color: var(--hm-soft-ink); background: var(--hm-surface-soft); border: 1px solid var(--hm-field-line); }

  .ad-submit {
    height: 50px; margin-top: 6px; border: 0; border-radius: 999px;
    background: var(--hm-pink); color: var(--hm-on-pink); font-size: 17px; font-weight: 500;
    box-shadow: 0 10px 22px var(--hm-pink-shadow);
    transition: background .15s, transform .05s;
  }
  .ad-submit:hover:not(:disabled) { background: var(--hm-pink-hover); }
  .ad-submit:active:not(:disabled) { transform: translateY(1px); }
  .ad-submit:disabled { opacity: .65; cursor: wait; }

  /* Preview */
  .ad-preview-card { padding: 24px 20px 20px; position: sticky; top: 24px; }
  .ad-preview-label { margin: 4px 0 16px 4px; }
  .ad-preview {
    padding: 22px 16px 18px; border-radius: 18px;
    background: var(--hm-preview);
    border: 1px solid var(--hm-preview-line);
    box-shadow: var(--hm-surface-shadow);
  }
  /* Shade shown as a soft glossy dot in the chosen colour */
  .ad-sphere {
    width: 70%; max-width: 160px; aspect-ratio: 1; margin: 0 auto; border-radius: 50%;
    background-image:
      radial-gradient(circle at 32% 26%, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0.18) 22%, rgba(255, 255, 255, 0) 42%),
      radial-gradient(circle at 70% 78%, rgba(0, 0, 0, 0.12) 0%, rgba(0, 0, 0, 0) 55%);
    box-shadow: 0 12px 26px rgba(120, 80, 60, 0.18), inset 0 -6px 14px rgba(0, 0, 0, 0.06);
    transition: background-color .2s;
  }
  .ad-preview-text { display: flex; flex-direction: column; gap: 10px; margin: 22px 4px 18px; }
  .ad-skel { display: block; height: 16px; border-radius: 999px; background: var(--hm-skeleton); }
  .ad-p-brand, .ad-p-name, .ad-p-shade { margin: 0; overflow-wrap: anywhere; }
  .ad-p-brand { font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; color: var(--hm-muted); }
  .ad-p-name { font-family: var(--font-young-serif), Georgia, serif; font-size: 18px; line-height: 1.2; }
  .ad-p-shade { font-size: 14px; color: var(--hm-soft-ink); }
  .ad-preview-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 0 4px; }
  .ad-chip { padding: 6px 12px; border-radius: 999px; background: var(--hm-pill); font-size: 14px; }
  .ad-buy {
    display: inline-grid; place-items: center; min-width: 60px; height: 40px; padding: 0 14px;
    border-radius: 999px; border: 1.5px solid var(--hm-ink); color: var(--hm-ink);
    font-size: 14px; text-decoration: none; transition: background .15s;
  }
  a.ad-buy:hover { background: var(--hm-hover); }
  .ad-buy.disabled { opacity: .45; cursor: not-allowed; }

  /* Tablets and phones: stack the preview under the form */
  @media (max-width: 900px) {
    .ad-layout { grid-template-columns: 1fr; padding-top: 28px; max-width: 560px; }
    .ad-preview-card { position: static; }
    .ad-sphere { max-width: 130px; }
  }
  @media (max-width: 520px) {
    .ad-topbar { padding: 14px 16px; }
    .ad-logo { font-size: 26px; }
    .ad-badge { font-size: 13px; padding: 4px 10px; }
    .ad-layout { padding: 20px 16px 0; gap: 20px; }
    .ad-glass { border-radius: 22px; }
    .ad-form-card, .ad-users-card, .ad-list-card { padding: 24px 18px 22px; }
    .ad-product { flex-direction: column; align-items: stretch; gap: 10px; }
    .ad-edit-grid { grid-template-columns: minmax(0, 1fr); }
    .ad-shade { grid-template-columns: auto minmax(0, 1fr) auto; padding-bottom: 12px; }
    .ad-shade-hex { grid-column: 1 / 3; }
    .ad-shade-tone { grid-column: 1 / 3; }
    .ad-shade-name { grid-column: 2 / -1; }
    .ad-tabs { padding: 16px 16px 0; }
    .ad-title { font-size: 30px; }
    .ad-form { margin-top: 22px; gap: 16px; }
    .ad-input { height: 46px; }
    .ad-preview-card { padding: 24px 16px 18px; }
  }
`;
