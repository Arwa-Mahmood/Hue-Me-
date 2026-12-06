"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import ProfileGate from "@/components/ProfileGate";
import { useProfile } from "@/components/useProfile";
import { useRecommendations } from "@/components/useRecommendations";
import { OutfitPiece, SavedOutfit, outfitMainPiece, outfitsApi, pieceName } from "@/lib/activity";
import { MATCH_LABEL, Palette, explainMatch } from "@/lib/colourMatch";
import { MAX_PIECES, type Zone, buildOutfits, pieceGarment, pieceMatch } from "@/lib/garments";
import type { Profile } from "@/lib/profile";
import { tryOnHref } from "@/lib/tryOnLink";
import { CatalogueProduct, WardrobeItem, wardrobeApi } from "@/lib/wardrobe";
import FlatLay from "./FlatLay";
import Garment from "./Garment";
import "./outfits.css";

// Same categories as the wardrobe (backend/wardrobe/store.py CLOTHING_CATEGORIES)
type Slot = "top" | "bottom" | "dress" | "outerwear" | "accessory";
const SLOTS: { slot: Slot; category: string; label: string }[] = [
  { slot: "top", category: "Top", label: "Top" },
  { slot: "bottom", category: "Bottom", label: "Bottoms" },
  { slot: "dress", category: "Dress", label: "Dress" },
  { slot: "outerwear", category: "Outerwear", label: "Outerwear" },
  { slot: "accessory", category: "Accessory", label: "Accessory" },
];

// One clothing piece in one colour, from the user's wardrobe or the catalogue
type Piece = OutfitPiece;
type Source = "wardrobe" | "catalogue";

// Outfits used to be saved in the browser only. Move any old ones to the account once.
const OLD_SAVED_KEY = "hueme_outfits";
async function moveOldOutfits(): Promise<boolean> {
  let old: { pieces?: { key: string; name: string; colourName?: string | null; hex: string; slot: Slot }[] }[] = [];
  try {
    old = JSON.parse(localStorage.getItem(OLD_SAVED_KEY) || "[]");
  } catch {
    /* unreadable: nothing to move */
  }
  if (!Array.isArray(old) || !old.length) return false;
  localStorage.removeItem(OLD_SAVED_KEY); // first, so the move can't run twice
  for (const o of [...old].reverse()) {
    if (!Array.isArray(o?.pieces) || !o.pieces.length) continue;
    await outfitsApi.save(o.pieces.map((p) => ({ key: p.key, name: p.name, colour_name: p.colourName ?? null, hex: p.hex, slot: p.slot })))
      .catch(() => {});
  }
  return true;
}

const slotFor = (category: string) =>
  SLOTS.find((s) => s.category.toLowerCase() === category.toLowerCase())?.slot;

function fromWardrobe(items: WardrobeItem[]): Piece[] {
  return items.flatMap((i) => {
    const slot = slotFor(i.category);
    return slot ? [{ key: `w${i.item_id}`, name: i.name, colour_name: i.colour_name, hex: i.colour_hex, slot }] : [];
  });
}

function fromCatalogue(products: CatalogueProduct[]): Piece[] {
  return products.flatMap((p) => {
    const slot = slotFor(p.category);
    return slot
      ? p.colours.map((c) => ({ key: `c${p.product_id}${c.hex}`, name: p.name, colour_name: c.name, hex: c.hex, slot }))
      : [];
  });
}

// Groups for swapping pieces by hand. Jewellery and extras can be worn several at a time.
const GROUPS: { zone: Zone; label: string; max: number }[] = [
  { zone: "inner", label: "Tops & dresses", max: 1 },
  { zone: "outer", label: "Jackets & coats", max: 1 },
  { zone: "lower", label: "Bottoms", max: 1 },
  { zone: "feet", label: "Shoes", max: 1 },
  { zone: "bag", label: "Bags", max: 1 },
  { zone: "jewel", label: "Jewellery", max: 3 },
  { zone: "extra", label: "Extras", max: 2 },
];

const isDress = (p: Piece) => pieceGarment(p).kind === "dress";
// For picking, a dress sits with the tops (it replaces the top); on the board it's drawn tall
// where the bottoms go.
const zoneOf = (p: Piece): Zone => (isDress(p) ? "inner" : pieceGarment(p).zone);

// Outfit Builder: put outfits together from your own wardrobe (or the catalogue), shown as a
// flat lay so you can picture them, with which pieces suit your colours and why.
export default function OutfitsPage() {
  const { profile, status } = useProfile();
  return (
    <AppShell current="/outfits">
      <ProfileGate status={status} profile={profile}>
        {(p) => <OutfitBuilder profile={p} />}
      </ProfileGate>
    </AppShell>
  );
}

function OutfitBuilder({ profile }: { profile: Profile }) {
  void profile;
  // Clothes are matched against the core palette (base_hex), before any time/season shift
  const recs = useRecommendations();
  const [pieces, setPieces] = useState<Record<Source, Piece[]> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [source, setSource] = useState<Source>("wardrobe");
  const [chosen, setChosen] = useState<Piece[]>([]);
  const [looks, setLooks] = useState<Piece[][] | null>(null);
  const [lookIndex, setLookIndex] = useState(0);
  const [onlySuits, setOnlySuits] = useState(false);
  const [saved, setSaved] = useState<SavedOutfit[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    moveOldOutfits()
      .then(() => outfitsApi.list())
      .then(setSaved)
      .catch(() => setSaveError("Couldn't load your saved outfits."));
    Promise.all([wardrobeApi.list(), wardrobeApi.catalogue()])
      .then(([mine, catalogue]) => {
        setPieces({ wardrobe: fromWardrobe(mine), catalogue: fromCatalogue(catalogue) });
        if (!mine.length) setSource("catalogue");
      })
      .catch((err: Error) => setLoadError(err.message));
  }, []);

  const palette: Palette | null = useMemo(
    () => (recs.data ? { wear: recs.data.wear.map((c) => ({ ...c, hex: c.base_hex })), avoid: recs.data.avoid } : null),
    [recs.data],
  );

  if (loadError || recs.error) {
    return <p className="app-card app-pad app-error" role="alert">Couldn&apos;t load your clothes: {loadError || recs.error}</p>;
  }
  if (!pieces || !recs.data || !palette) return <p className="app-card app-pad app-muted" role="status">Loading clothes…</p>;

  const season = recs.data.season;
  const shown = pieces[source];
  const suits = (p: Piece) => {
    const k = pieceMatch(p, palette).kind;
    return k === "suits" || k === "neutral";
  };
  const pool = onlySuits ? shown.filter(suits) : shown;

  const showLook = (list: Piece[][], i: number) => {
    setLooks(list);
    setLookIndex(i);
    setChosen(list[i] ?? []);
    setJustSaved(false);
  };
  const styleMe = () => {
    const list = buildOutfits(pool, palette);
    showLook(list, 0);
  };
  const step = (d: number) => looks && looks.length && showLook(looks, (lookIndex + d + looks.length) % looks.length);

  const changeSource = (s: Source) => {
    setSource(s);
    setLooks(null);
    setChosen([]);
  };

  // Swapping by hand: one per group, except jewellery and extras. A dress replaces the top.
  const toggle = (piece: Piece) => {
    setJustSaved(false);
    setChosen((list) => {
      if (list.some((p) => p.key === piece.key)) return list.filter((p) => p.key !== piece.key);
      const zone = zoneOf(piece);
      const group = GROUPS.find((g) => g.zone === zone)!;
      let next = list.filter((p) => !(group.max === 1 && zoneOf(p) === zone));
      if (group.max > 1) {
        const same = next.filter((p) => zoneOf(p) === zone);
        if (same.length >= group.max) next = next.filter((p) => p.key !== same[0].key);
      }
      // A dress replaces the top (same group) and the bottoms; bottoms replace a dress
      if (isDress(piece)) next = next.filter((p) => zoneOf(p) !== "lower");
      if (zone === "lower") next = next.filter((p) => !isDress(p));
      return [...next, piece].slice(-MAX_PIECES);
    });
  };

  const save = () => {
    setSaveError(null);
    outfitsApi.save(chosen)
      .then((o) => {
        setSaved((list) => [o, ...list]);
        setJustSaved(true);
      })
      .catch((err: Error) => setSaveError(`Couldn't save the outfit: ${err.message}`));
  };
  const remove = (id: number) => {
    setSaveError(null);
    outfitsApi.remove(id)
      .then(() => setSaved((list) => list.filter((s) => s.outfit_id !== id)))
      .catch((err: Error) => setSaveError(`Couldn't delete the outfit: ${err.message}`));
  };
  const wearAgain = (s: SavedOutfit) => {
    setChosen(s.pieces);
    setLooks(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // The try-on recolours the top (or dress / jacket) in the photo
  const tryHref = (list: Piece[]) => {
    const main = outfitMainPiece(list);
    return main ? tryOnHref({ kind: "clothes", hex: main.hex, name: `Outfit: ${list.map(pieceName).join(", ")}` }) : null;
  };
  const chosenTry = tryHref(chosen);
  const canStyle = pool.some((p) => ["inner", "outer", "lower"].includes(pieceGarment(p).zone));

  return (
    <>
      <section className="app-card app-pad">
        <h1 className="app-h1">Outfit Builder</h1>
        <p className="app-muted">
          {source === "wardrobe"
            ? `We put outfits together from your ${shown.length} wardrobe piece${shown.length === 1 ? "" : "s"}, picked for your ${season} colours.`
            : `Outfits from the Hue&Me catalogue, picked for your ${season} colours.`}
        </p>
        <div className="out-controls">
          <div className="app-segment" role="radiogroup" aria-label="Choose clothes from">
            <button type="button" role="radio" aria-checked={source === "wardrobe"} onClick={() => changeSource("wardrobe")}>
              My wardrobe ({pieces.wardrobe.length})
            </button>
            <button type="button" role="radio" aria-checked={source === "catalogue"} onClick={() => changeSource("catalogue")}>
              Catalogue ({pieces.catalogue.length})
            </button>
          </div>
          <label className="out-filter">
            <input type="checkbox" checked={onlySuits} onChange={(e) => { setOnlySuits(e.target.checked); setLooks(null); }} />
            Only use pieces that suit me
          </label>
        </div>
      </section>

      {shown.length === 0 ? (
        <section className="app-card app-pad">
          <p className="app-muted">
            {source === "wardrobe"
              ? "Your wardrobe is empty. Add your own pieces (like \"denim jacket\", \"white sneakers\", \"gold hoops\") and we'll style them for you."
              : "There are no clothes in the catalogue yet."}
          </p>
          <Link href="/wardrobe" className="app-link">Go to my wardrobe</Link>
        </section>
      ) : (
        <>
          <div className="out-layout">
            <section className="app-card app-pad out-board-card" aria-label="Your outfit">
              <div className="out-board-head">
                <button type="button" className="app-button out-style" onClick={styleMe} disabled={!canStyle}>
                  {looks ? "Restyle" : "✨ Style me"}
                </button>
                {looks && looks.length > 1 && (
                  <div className="out-stepper">
                    <button type="button" className="out-step" onClick={() => step(-1)} aria-label="Previous look">‹</button>
                    <span className="app-small" aria-live="polite">Look {lookIndex + 1} of {looks.length}</span>
                    <button type="button" className="out-step" onClick={() => step(1)} aria-label="Next look">›</button>
                  </div>
                )}
              </div>
              {looks && looks.length === 0 && (
                <p className="app-muted app-small">Add at least a top and bottoms (or a dress) to get full outfits.</p>
              )}
              {!canStyle && (
                <p className="app-muted app-small">Add a top, bottoms or a dress to your wardrobe so we can build outfits.</p>
              )}
              <FlatLay pieces={chosen} />
            </section>

            <aside className="out-side">
              <WhyThisOutfit pieces={chosen} palette={palette} season={season} />
              <button type="button" className="app-button out-save" onClick={save} disabled={!chosen.length || justSaved}>
                {justSaved ? "Saved ✓" : "Save outfit"}
              </button>
              {chosenTry && <Link href={chosenTry} className="app-button out-save">Try this outfit on</Link>}
              {chosen.length > 0 && (
                <button type="button" className="out-text-btn" onClick={() => { setChosen([]); setLooks(null); }}>Clear board</button>
              )}
              {saveError && <p className="app-error app-small" role="alert">{saveError}</p>}
            </aside>
          </div>

          <section className="app-card app-pad" aria-labelledby="out-swap">
            <p className="app-label" id="out-swap">Swap pieces</p>
            <p className="app-muted app-small out-swap-note">Tap a piece to put it on the board or take it off.</p>
            <div className="out-groups">
              {GROUPS.map(({ zone, label }) => {
                const options = shown.filter((p) => zoneOf(p) === zone);
                if (!options.length) return null;
                return (
                  <div key={zone} className="out-group">
                    <p className="app-small out-group-label">{label}</p>
                    <PiecePicker options={options} palette={palette} onlySuits={onlySuits}
                      chosen={chosen} onToggle={toggle} label={label} />
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}

      {saved.length > 0 && (
        <section className="app-card app-pad" aria-labelledby="out-saved">
          <p className="app-label" id="out-saved">Saved outfits</p>
          <ul className="out-saved">
            {saved.map((s) => (
              <li key={s.outfit_id}>
                <FlatLay pieces={s.pieces} compact />
                <p className="out-saved-names app-small">{s.pieces.map(pieceName).join(", ")}</p>
                <div className="out-saved-actions">
                  <button type="button" className="out-text-btn" onClick={() => wearAgain(s)}>Wear again</button>
                  {tryHref(s.pieces) && <Link className="out-text-btn" href={tryHref(s.pieces)!}>Try on</Link>}
                  <button type="button" className="out-text-btn out-delete" onClick={() => remove(s.outfit_id)}>Delete</button>
                </div>
              </li>
            ))}
          </ul>
          <p className="app-muted app-small">Saved to your account. They also show in Try on and History.</p>
        </section>
      )}
    </>
  );
}

function PiecePicker({
  options,
  palette,
  onlySuits,
  chosen,
  onToggle,
  label,
}: {
  options: Piece[];
  palette: Palette;
  onlySuits: boolean;
  chosen: Piece[];
  onToggle: (piece: Piece) => void;
  label: string;
}) {
  const rows = options
    .map((piece) => ({ piece, match: pieceMatch(piece, palette) }))
    .filter(({ match }) => !onlySuits || match.kind === "suits" || match.kind === "neutral");

  if (!rows.length) return <p className="app-muted app-small">Nothing here suits your palette yet.</p>;

  return (
    <div className="out-items" role="group" aria-label={label}>
      {rows.map(({ piece, match }) => {
        const g = pieceGarment(piece);
        return (
          <button
            key={piece.key}
            type="button"
            aria-pressed={chosen.some((p) => p.key === piece.key)}
            className="out-item"
            onClick={() => onToggle(piece)}
          >
            <span className="out-item-thumb" aria-hidden="true">
              <Garment kind={g.kind} hex={piece.hex} denim={g.denim} stripes={g.stripes} />
            </span>
            <span className="out-item-name">
              {piece.name}
              {piece.colour_name && <span className="out-item-colour-name">{piece.colour_name}</span>}
            </span>
            <span className={`out-badge out-badge-${match.kind}`}>{MATCH_LABEL[match.kind]}</span>
          </button>
        );
      })}
    </div>
  );
}

function WhyThisOutfit({ pieces, palette, season }: { pieces: Piece[]; palette: Palette; season: string }) {
  if (!pieces.length) {
    return (
      <section className="app-card app-pad">
        <p className="app-label">Why this outfit?</p>
        <p className="app-muted app-small">Style an outfit to see how it works with your colours.</p>
      </section>
    );
  }
  const matches = pieces.map((piece) => ({ piece, match: pieceMatch(piece, palette) }));
  const good = matches.filter(({ match }) => match.kind === "suits" || match.kind === "neutral").length;
  const avoid = matches.filter(({ match }) => match.kind === "avoid").length;
  const summary =
    avoid > 0
      ? `${avoid} piece${avoid > 1 ? "s" : ""} to swap: ${avoid > 1 ? "they're" : "it's"} close to colours that don't suit you.`
      : good === pieces.length
        ? "Great match: every piece works with your colours."
        : `${good} of ${pieces.length} pieces work with your colours.`;

  return (
    <section className="app-card app-pad" aria-live="polite">
      <p className="app-label">Why this outfit?</p>
      <p className="out-summary">{summary}</p>
      <ul className="out-reasons">
        {matches.map(({ piece, match }) => (
          <li key={piece.key}>
            <span className="app-dot" style={{ backgroundColor: piece.hex }} aria-hidden="true" />
            <span className="app-small">{explainMatch(pieceName(piece), match, season)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}