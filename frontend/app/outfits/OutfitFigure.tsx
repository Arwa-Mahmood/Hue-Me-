// A simple flat figure wearing the chosen colours. Empty parts are drawn as dashed outlines.
// The face uses the user's own skin shade. A dress replaces the top and bottoms; outerwear
// is drawn as an open jacket over the top.

const EMPTY = { fill: "var(--hm-skeleton)", stroke: "var(--hm-line-dashed)", strokeDasharray: "4 3" };
const part = (hex?: string) => (hex ? { fill: hex, stroke: "var(--hm-swatch-edge)" } : EMPTY);

export default function OutfitFigure({
  skin,
  top,
  bottom,
  dress,
  outerwear,
  accessory,
}: {
  skin: string;
  top?: string;
  bottom?: string;
  dress?: string;
  outerwear?: string;
  accessory?: string;
}) {
  return (
    <svg viewBox="0 0 140 250" role="img" aria-label="Preview of your outfit" className="out-figure">
      {/* head, neck, legs and feet in skin tone */}
      <rect x="62" y="44" width="16" height="14" rx="4" fill={skin} />
      <circle cx="70" cy="30" r="20" fill={skin} stroke="var(--hm-swatch-edge)" />
      <rect x="54" y="200" width="12" height="34" rx="5" fill={skin} />
      <rect x="74" y="200" width="12" height="34" rx="5" fill={skin} />

      {dress ? (
        <path d="M44 58 h52 l20 46 -14 6 -10 -22 v26 l14 92 h-72 l14 -92 v-26 l-10 22 -14 -6 z" strokeWidth="1.5" {...part(dress)} />
      ) : (
        <>
          {/* bottoms: two legs */}
          <path d="M48 138 h44 l-4 82 h-16 l-2 -60 -2 60 h-16 z" strokeWidth="1.5" {...part(bottom)} />
          {/* top: body and sleeves */}
          <path d="M44 58 h52 l20 46 -14 6 -10 -22 v50 h-44 v-50 l-10 22 -14 -6 z" strokeWidth="1.5" {...part(top)} />
        </>
      )}

      {/* outerwear: open jacket over the top (only drawn once chosen) */}
      {outerwear && (
        <g fill={outerwear} stroke="var(--hm-swatch-edge)" strokeWidth="1.5">
          <path d="M44 58 h14 l4 90 h-20 v-60 l-10 22 -14 -6 z" />
          <path d="M96 58 h-14 l-4 90 h20 v-60 l10 22 14 -6 z" />
        </g>
      )}

      {/* accessory: a bag at the side */}
      <path d="M108 114 q8 -14 16 0" fill="none" stroke={accessory ?? "var(--hm-line-dashed)"} strokeWidth="2.5" />
      <rect x="102" y="114" width="28" height="24" rx="5" strokeWidth="1.5" {...part(accessory)} />
    </svg>
  );
}
