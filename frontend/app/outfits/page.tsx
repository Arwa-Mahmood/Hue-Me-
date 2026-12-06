"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AppShell from "@/components/AppShell";
import ProfileGate from "@/components/ProfileGate";
import { useProfile } from "@/components/useProfile";
import { useRecommendations } from "@/components/useRecommendations";
import { OutfitPiece, SavedOutfit, outfitMainPiece, outfitsApi, pieceName } from "@/lib/activity";
import { MATCH_LABEL, Palette, explainMatch, matchColour } from "@/lib/colourMatch";
import type { Profile } from "@/lib/profile";
import { tryOnHref } from "@/lib/tryOnLink";
import { CatalogueProduct, WardrobeItem, wardrobeApi } from "@/lib/wardrobe";
import OutfitFigure from "./OutfitFigure";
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
type Outfit = Partial<Record<Slot, Piece>>;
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

// Outfit Builder: put an outfit together from your wardrobe (or the catalogue) and see which
// pieces suit your colours, and why.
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
  // Clothes are matched against the core palette (base_hex), before any time/season shift
  const recs = useRecommendations();
  const [pieces, setPieces] = useState<Record<Source, Piece[]> | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [source, setSource] = useState<Source>("wardrobe");
  const [outfit, setOutfit] = useState<Outfit>({});
  const [onlySuits, setOnlySuits] = useState(false);
  const [saved, setSaved] = useState<SavedOutfit[]>([]);
  const [saveError, setSaveError] = useState<string | null>(null);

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

  if (loadError || recs.error) {
    return <p className="app-card app-pad app-error" role="alert">Couldn&apos;t load your clothes: {loadError || recs.error}</p>;
  }
  if (!pieces || !recs.data) return <p className="app-card app-pad app-muted" role="status">Loading clothes…</p>;

  const palette: Palette = {
    wear: recs.data.wear.map((c) => ({ ...c, hex: c.base_hex })),
    avoid: recs.data.avoid,
  };
  const season = recs.data.season;
  const shown = pieces[source];

  const choose = (piece: Piece) =>
    setOutfit((o) => {
      if (o[piece.slot]?.key === piece.key) return { ...o, [piece.slot]: undefined };
      const next = { ...o, [piece.slot]: piece };
      // A dress replaces the top and bottoms, and the other way round
      if (piece.slot === "dress") return { ...next, top: undefined, bottom: undefined };
      if (piece.slot === "top" || piece.slot === "bottom") return { ...next, dress: undefined };
      return next;
    });

  const chosen = SLOTS.map((s) => outfit[s.slot]).filter((p): p is Piece => !!p);

  const save = () => {
    setSaveError(null);
    outfitsApi.save(chosen)
      .then((o) => setSaved((list) => [o, ...list]))
      .catch((err: Error) => setSaveError(`Couldn't save the outfit: ${err.message}`));
  };
  const remove = (id: number) => {
    setSaveError(null);
    outfitsApi.remove(id)
      .then(() => setSaved((list) => list.filter((s) => s.outfit_id !== id)))
      .catch((err: Error) => setSaveError(`Couldn't delete the outfit: ${err.message}`));
  };
  const wearAgain = (s: SavedOutfit) => setOutfit(Object.fromEntries(s.pieces.map((p) => [p.slot, p])));
  // The try-on recolours the top (or dress / jacket) in the photo
  const tryHref = (pieces: Piece[]) => {
    const main = outfitMainPiece(pieces);
    return main ? tryOnHref({ kind: "clothes", hex: main.hex, name: `Outfit: ${pieces.map(pieceName).join(", ")}` }) : null;
  };
  const chosenTry = tryHref(chosen);

  return (
    <>
      <section className="app-card app-pad">
        <h1 className="app-h1">Outfit Builder</h1>
        <p className="app-muted">
          Pick a piece for each part. We&apos;ll show which ones suit your {season} colours.
        </p>
        <div className="out-controls">
          <div className="app-segment" role="radiogroup" aria-label="Choose clothes from">
            <button type="button" role="radio" aria-checked={source === "wardrobe"} onClick={() => setSource("wardrobe")}>
              My wardrobe ({pieces.wardrobe.length})
            </button>
            <button type="button" role="radio" aria-checked={source === "catalogue"} onClick={() => setSource("catalogue")}>
              Catalogue ({pieces.catalogue.length})
            </button>
          </div>
          <label className="out-filter">
            <input type="checkbox" checked={onlySuits} onChange={(e) => setOnlySuits(e.target.checked)} />
            Only show pieces that suit me
          </label>
        </div>
      </section>

      {shown.length === 0 ? (
        <section className="app-card app-pad">
          <p className="app-muted">
            {source === "wardrobe"
              ? "Your wardrobe is empty. Add some pieces first, or build from the catalogue."
              : "There are no clothes in the catalogue yet."}
          </p>
          <Link href="/wardrobe" className="app-link">Go to my wardrobe</Link>
        </section>
      ) : (
        <div className="out-layout">
          <div className="out-pickers">
            {SLOTS.map(({ slot, label }) => {
              const options = shown.filter((p) => p.slot === slot);
              if (!options.length) return null;
              return (
                <section key={slot} className="app-card app-pad" aria-labelledby={`out-${slot}`}>
                  <p className="app-label" id={`out-${slot}`}>{label}</p>
                  <SlotPicker
                    options={options}
                    palette={palette}
                    onlySuits={onlySuits}
                    selectedKey={outfit[slot]?.key}
                    onChoose={choose}
                    label={label}
                  />
                </section>
              );
            })}
          </div>

          <aside className="out-side">
            <section className="app-card app-pad out-preview" aria-label="Outfit preview">
              <OutfitFigure
                skin={profile.skin_hex}
                top={outfit.top?.hex}
                bottom={outfit.bottom?.hex}
                dress={outfit.dress?.hex}
                outerwear={outfit.outerwear?.hex}
                accessory={outfit.accessory?.hex}
              />
            </section>

            <WhyThisOutfit pieces={chosen} palette={palette} season={season} />

            <button type="button" className="app-button out-save" onClick={save} disabled={!chosen.length}>
              Save outfit
            </button>
            {chosenTry && <Link href={chosenTry} className="app-button out-save">Try this outfit on</Link>}
            {saveError && <p className="app-error app-small" role="alert">{saveError}</p>}
          </aside>
        </div>
      )}

      {saved.length > 0 && (
        <section className="app-card app-pad" aria-labelledby="out-saved">
          <p className="app-label" id="out-saved">Saved outfits</p>
          <ul className="out-saved">
            {saved.map((s) => (
              <li key={s.outfit_id}>
                <span className="out-saved-dots" aria-hidden="true">
                  {s.pieces.map((p) => <span key={p.key} className="app-dot" style={{ backgroundColor: p.hex }} />)}
                </span>
                <span className="out-saved-names">{s.pieces.map(pieceName).join(", ")}</span>
                <button type="button" className="out-text-btn" onClick={() => wearAgain(s)}>Wear again</button>
                {tryHref(s.pieces) && <Link className="out-text-btn" href={tryHref(s.pieces)!}>Try on</Link>}
                <button type="button" className="out-text-btn out-delete" onClick={() => remove(s.outfit_id)}>Delete</button>
              </li>
            ))}
          </ul>
          <p className="app-muted app-small">Saved to your account. They also show in Try on and History.</p>
        </section>
      )}
    </>
  );
}

function SlotPicker({
  options,
  palette,
  onlySuits,
  selectedKey,
  onChoose,
  label,
}: {
  options: Piece[];
  palette: Palette;
  onlySuits: boolean;
  selectedKey: string | undefined;
  onChoose: (piece: Piece) => void;
  label: string;
}) {
  const rows = options
    .map((piece) => ({ piece, match: matchColour(piece.hex, palette) }))
    .filter(({ match }) => !onlySuits || match.kind === "suits" || match.kind === "neutral");

  if (!rows.length) return <p className="app-muted app-small">Nothing here suits your palette yet.</p>;

  return (
    <div className="out-items" role="radiogroup" aria-label={label}>
      {rows.map(({ piece, match }) => (
        <button
          key={piece.key}
          type="button"
          role="radio"
          aria-checked={selectedKey === piece.key}
          className="out-item"
          onClick={() => onChoose(piece)}
        >
          <span className="out-item-colour" style={{ backgroundColor: piece.hex }} aria-hidden="true" />
          <span className="out-item-name">
            {piece.name}
            {piece.colour_name && <span className="out-item-colour-name">{piece.colour_name}</span>}
          </span>
          <span className={`out-badge out-badge-${match.kind}`}>{MATCH_LABEL[match.kind]}</span>
        </button>
      ))}
    </div>
  );
}

function WhyThisOutfit({ pieces, palette, season }: { pieces: Piece[]; palette: Palette; season: string }) {
  if (!pieces.length) {
    return (
      <section className="app-card app-pad">
        <p className="app-label">Why this outfit?</p>
        <p className="app-muted app-small">Pick some pieces to see how they work with your colours.</p>
      </section>
    );
  }
  const matches = pieces.map((piece) => ({ piece, match: matchColour(piece.hex, palette) }));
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
