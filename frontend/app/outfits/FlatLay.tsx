// The outfit as a flat lay, like a Pinterest outfit board: tops on the left (jacket layered
// behind the top), bottoms or dress tall on the right, jewellery in the top corner, and the
// bag, extras and shoes along the bottom left.
import type { OutfitPiece } from "@/lib/activity";
import { type Zone, pieceGarment } from "@/lib/garments";
import Garment from "./Garment";

function Item({ piece, className }: { piece: OutfitPiece; className?: string }) {
  const g = pieceGarment(piece);
  const label = piece.colour_name ? `${piece.name} (${piece.colour_name})` : piece.name;
  return (
    <Garment kind={g.kind} hex={piece.hex} denim={g.denim} stripes={g.stripes}
      className={`fl-item ${className ?? ""}`} title={label} />
  );
}

export default function FlatLay({ pieces, compact = false }: { pieces: OutfitPiece[]; compact?: boolean }) {
  const zone = (z: Zone) => pieces.filter((p) => pieceGarment(p).zone === z);
  const inner = zone("inner"), outer = zone("outer"), lower = zone("lower");
  const feet = zone("feet"), bags = zone("bag"), jewel = zone("jewel"), extra = zone("extra");

  if (!pieces.length) {
    return (
      <div className={`fl-board fl-empty${compact ? " fl-compact" : ""}`}>
        {!compact && <p>Tap <strong>Style me</strong> or pick some pieces to see your outfit here.</p>}
      </div>
    );
  }

  // Upper left: jacket behind, top in front. With only one of them it fills the space.
  const top = inner[0], jacket = outer[0];
  return (
    <div className={`fl-board${compact ? " fl-compact" : ""}`} role="img"
      aria-label={`Outfit: ${pieces.map((p) => p.name).join(", ")}`}>
      <div className="fl-upper">
        {jacket && <Item piece={jacket} className={top ? "fl-layer-back" : "fl-solo"} />}
        {top && <Item piece={top} className={jacket ? "fl-layer-front" : "fl-solo"} />}
        {!top && !jacket && bags[0] && <Item piece={bags[0]} className="fl-solo fl-small" />}
      </div>
      <div className="fl-jewel">
        {jewel.map((p) => <Item key={p.key} piece={p} />)}
      </div>
      <div className="fl-lower">
        {lower.slice(0, 1).map((p) => <Item key={p.key} piece={p} />)}
      </div>
      <div className="fl-acc">
        {(top || jacket ? bags : bags.slice(1)).map((p) => <Item key={p.key} piece={p} className="fl-bag" />)}
        {extra.map((p) => <Item key={p.key} piece={p} className="fl-extra" />)}
      </div>
      <div className="fl-feet">
        {feet.slice(0, 1).map((p) => <Item key={p.key} piece={p} />)}
      </div>
    </div>
  );
}
