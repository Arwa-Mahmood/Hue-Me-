// Flat-lay drawings of each kind of clothing, filled with the piece's own colour.
// Denim pieces get contrast stitching; anything named "striped" gets white stripes.
import { useId } from "react";
import { type GarmentKind, lightness, shade } from "@/lib/garments";

type Look = {
  fill: string; // main fill (colour or stripe pattern)
  hex: string;
  line: string; // outline and seams
  detail: string; // stitching, ribs, pockets
  deep: string; // inside / shadow
  denim: boolean;
};

const GOLD = "#C9A24A";

export default function Garment({
  kind,
  hex,
  denim = false,
  stripes = false,
  className,
  title,
}: {
  kind: GarmentKind;
  hex: string;
  denim?: boolean;
  stripes?: boolean;
  className?: string;
  title?: string;
}) {
  const id = useId().replace(/:/g, "");
  const dark = lightness(hex) < 0.25;
  const look: Look = {
    fill: stripes ? `url(#st${id})` : hex,
    hex,
    line: dark ? shade(hex, -0.28) : shade(hex, 0.32),
    detail: denim ? "#D9A54E" : dark ? shade(hex, -0.18) : shade(hex, 0.2),
    deep: shade(hex, 0.35),
    denim,
  };
  const Draw = DRAWINGS[kind];
  return (
    <svg viewBox={VIEWBOX[kind]} className={className} role={title ? "img" : undefined}
      aria-label={title} aria-hidden={title ? undefined : true}>
      {stripes && (
        <defs>
          <pattern id={`st${id}`} width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill={hex} />
            <rect width="2.2" height="6" fill="#FFFFFF" opacity="0.85" />
          </pattern>
        </defs>
      )}
      <g strokeLinejoin="round" strokeLinecap="round">
        <Draw {...look} />
      </g>
    </svg>
  );
}

const VIEWBOX: Record<GarmentKind, string> = {
  tshirt: "0 0 100 100", shirt: "0 0 100 100", sweater: "0 0 100 100", hoodie: "0 0 100 100",
  jacket: "0 0 100 100", coat: "0 0 100 124",
  jeans: "0 0 70 124", trousers: "0 0 70 124", shorts: "0 0 70 62", skirt: "0 0 70 82", dress: "0 0 80 124",
  sneakers: "0 0 120 74", heels: "0 0 120 74", boots: "0 0 120 96", flats: "0 0 120 66",
  bag: "0 0 100 100", earrings: "0 0 84 50", necklace: "0 0 80 70", watch: "0 0 50 96", bracelet: "0 0 80 50",
  sunglasses: "0 0 100 40", hat: "0 0 100 62", scarf: "0 0 64 104", belt: "0 0 124 30",
};

const sw = 1.6; // outline width

// ---------- tops ----------

function Tshirt(l: Look) {
  return (
    <>
      <path d="M30 14 L40 10 Q50 19 60 10 L70 14 L91 29 L82 43 L72 37 L72 91 L28 91 L28 37 L18 43 L9 29 Z"
        fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M40 10 Q50 21 60 10" fill="none" stroke={l.detail} strokeWidth={2.4} />
      <path d="M21 39 L14 32 M79 39 L86 32 M28 87 L72 87" stroke={l.detail} strokeWidth={0.9} />
    </>
  );
}

function Shirt(l: Look) {
  return (
    <>
      <path d="M32 14 L42 10 L50 17 L58 10 L68 14 L84 24 L96 82 L86 85 L72 40 L72 93 L28 93 L28 40 L14 85 L4 82 L16 24 Z"
        fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M5.5 76 L15.5 79 M84.5 79 L94.5 76" stroke={l.line} strokeWidth={1.2} />
      <path d="M50 22 L50 93" stroke={l.line} strokeWidth={1} />
      {[32, 46, 60, 74, 87].map((y) => <circle key={y} cx="52.5" cy={y} r="1.3" fill={l.deep} />)}
      <path d="M42 10 L50 22 L45 27 L37 14 Z M58 10 L50 22 L55 27 L63 14 Z" fill={l.fill} stroke={l.line} strokeWidth={1.3} />
      <path d="M31 30 L41 30 L41 40 L31 40 Z" fill="none" stroke={l.detail} strokeWidth={0.9} />
    </>
  );
}

function Sweater(l: Look) {
  return (
    <>
      <path d="M30 12 Q50 21 70 12 L85 22 L97 80 L84 85 L74 44 L74 88 L26 88 L26 44 L16 85 L3 80 L15 22 Z"
        fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M33 13 Q50 25 67 13" fill="none" stroke={l.detail} strokeWidth={3.2} />
      {/* ribbed hem and cuffs */}
      <path d="M26 81 L74 81 M4.5 74 L17 78 M83 78 L95.5 74" stroke={l.line} strokeWidth={1} />
      {Array.from({ length: 12 }, (_, i) => 28 + i * 4).map((x) => (
        <path key={x} d={`M${x} 82.5 L${x} 87`} stroke={l.detail} strokeWidth={0.8} />
      ))}
      <path d="M38 30 Q36 55 38 76 M62 30 Q64 55 62 76" fill="none" stroke={l.detail} strokeWidth={0.6} opacity={0.6} />
    </>
  );
}

function Hoodie(l: Look) {
  return (
    <>
      <Sweater {...l} />
      <path d="M35 14 Q50 -3 65 14 Q50 26 35 14 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M45 21 L44 38 M55 21 L56 38" stroke={l.detail} strokeWidth={1.2} />
      <path d="M36 60 L64 60 L69 78 L31 78 Z" fill="none" stroke={l.line} strokeWidth={1.1} />
    </>
  );
}

// ---------- outerwear ----------

function Jacket(l: Look) {
  const stitch = l.denim ? { stroke: l.detail, strokeWidth: 0.9, strokeDasharray: "1.6 1.4", fill: "none" } : null;
  return (
    <>
      <path d="M30 12 L42 8 L50 15 L58 8 L70 12 L86 22 L97 84 L85 87 L74 42 L74 91 L26 91 L26 42 L15 87 L3 84 L14 22 Z"
        fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M42 8 L50 32 L39 36 L35 14 Z M58 8 L50 32 L61 36 L65 14 Z" fill={l.fill} stroke={l.line} strokeWidth={1.3} />
      <path d="M50 32 L50 91" stroke={l.line} strokeWidth={1.1} />
      {[44, 58, 72].map((y) => <circle key={y} cx="53" cy={y} r="1.5" fill={l.denim ? GOLD : l.deep} />)}
      <path d="M29 44 L45 44 L45 56 L29 56 Z M55 44 L71 44 L71 56 L55 56 Z" fill="none" stroke={l.line} strokeWidth={1} />
      <path d="M26 84 L74 84 M4.5 78 L16 81 M84 81 L95.5 78" stroke={l.line} strokeWidth={1} />
      {stitch && (
        <>
          <path d="M26 30 L41 30 M59 30 L74 30" {...stitch} />
          <path d="M30.5 45.5 L43.5 45.5 L43.5 54.5 L30.5 54.5 Z M56.5 45.5 L69.5 45.5 L69.5 54.5 L56.5 54.5 Z" {...stitch} />
          <path d="M27 86.5 L73 86.5 M33 32 L33 82 M67 32 L67 82" {...stitch} />
        </>
      )}
    </>
  );
}

function Coat(l: Look) {
  return (
    <>
      <path d="M30 12 L42 8 L50 15 L58 8 L70 12 L86 22 L97 92 L85 95 L74 44 L78 118 L22 118 L26 44 L15 95 L3 92 L14 22 Z"
        fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M42 8 L50 38 L36 44 L33 14 Z M58 8 L50 38 L64 44 L67 14 Z" fill={l.fill} stroke={l.line} strokeWidth={1.3} />
      <path d="M50 38 L52 118" stroke={l.line} strokeWidth={1.1} />
      <path d="M25 64 L75 64 L75 71 L25 71 Z" fill={l.fill} stroke={l.line} strokeWidth={1.1} />
      {[52, 82, 98].map((y) => <circle key={y} cx="56" cy={y} r="1.7" fill={l.deep} />)}
      <path d="M30 84 L42 84 M58 84 L70 84 M4.5 86 L16 89 M84 89 L95.5 86" stroke={l.line} strokeWidth={1} />
    </>
  );
}

// ---------- bottoms ----------

function Jeans(l: Look) {
  const stitch = { stroke: l.detail, strokeWidth: 0.9, strokeDasharray: "1.6 1.4", fill: "none" };
  return (
    <>
      <path d="M12 12 L58 12 L67 120 L40 120 L35 42 L30 120 L3 120 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M12 4 L58 4 L58 12 L12 12 Z" fill={l.fill} stroke={l.line} strokeWidth={1.3} />
      <path d="M12 19 Q23 21 25 12 M58 19 Q47 21 45 12 M35 12 L35 34 Q35 38 31 39" fill="none" stroke={l.line} strokeWidth={1} />
      <path d="M20 3 L20 13 M50 3 L50 13 M35 3 L35 13" stroke={l.line} strokeWidth={1.4} />
      <circle cx="38" cy="8" r="1.7" fill={GOLD} />
      <path d="M13 21 Q24 23 26.5 12.5 M57 21 Q46 23 43.5 12.5 M37.5 13 L37.5 34 M4 115.5 L30 115.5 M40.5 115.5 L66 115.5" {...stitch} />
      <path d="M16 40 Q19 75 15 110 M54 40 Q51 75 55 110" fill="none" stroke={l.deep} strokeWidth={0.7} opacity={0.35} />
    </>
  );
}

function Trousers(l: Look) {
  return (
    <>
      <path d="M12 12 L58 12 L66 120 L40 120 L35 42 L30 120 L4 120 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M12 5 L58 5 L58 12 L12 12 Z" fill={l.fill} stroke={l.line} strokeWidth={1.3} />
      <path d="M14 20 L22 12 M56 20 L48 12 M35 12 L35 32" fill="none" stroke={l.line} strokeWidth={1} />
      <path d="M22 18 L17 119 M48 18 L53 119" stroke={l.detail} strokeWidth={0.8} />
    </>
  );
}

function Shorts(l: Look) {
  return (
    <>
      <path d="M12 12 L58 12 L65 56 L40 58 L35 32 L30 58 L5 56 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M12 4 L58 4 L58 12 L12 12 Z" fill={l.fill} stroke={l.line} strokeWidth={1.3} />
      <path d="M12 19 Q23 21 25 12 M58 19 Q47 21 45 12 M35 12 L35 28" fill="none" stroke={l.line} strokeWidth={1} />
      {l.denim && <path d="M6 52.5 L30 54.5 M40 54.5 L64 52.5" stroke={l.detail} strokeWidth={0.9} strokeDasharray="1.6 1.4" />}
    </>
  );
}

function Skirt(l: Look) {
  return (
    <>
      <path d="M16 11 L54 11 L67 78 L3 78 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M16 4 L54 4 L54 11 L16 11 Z" fill={l.fill} stroke={l.line} strokeWidth={1.3} />
      {[[24, 14], [35, 35], [46, 56]].map(([top, bottom]) => (
        <path key={top} d={`M${top} 13 L${bottom} 77`} stroke={l.detail} strokeWidth={0.8} />
      ))}
    </>
  );
}

function Dress(l: Look) {
  return (
    <>
      <path d="M28 4 L31 4 L35 20 L45 20 L49 4 L52 4 L55 30 Q61 40 56 47 L75 120 L5 120 L24 47 Q19 40 25 30 Z"
        fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M24 47 Q40 52 56 47" fill="none" stroke={l.line} strokeWidth={1.1} />
      <path d="M35 20 Q40 27 45 20" fill="none" stroke={l.detail} strokeWidth={1} />
      <path d="M30 60 L20 118 M40 54 L40 119 M50 60 L60 118" stroke={l.detail} strokeWidth={0.7} opacity={0.7} />
    </>
  );
}

// ---------- shoes (drawn as a pair) ----------

const sole = (hex: string) => (lightness(hex) > 0.82 ? "#D8D4CC" : "#F3F1EC");

function Pair({ children, back }: { children: React.ReactNode; back: [number, number] }) {
  return (
    <>
      <g transform={`translate(${back[0]} ${back[1]}) scale(0.94)`} opacity={0.97}>{children}</g>
      <g>{children}</g>
    </>
  );
}

function Sneakers(l: Look) {
  const shoe = (
    <>
      <path d="M8 46 Q8 33 20 31 L38 27 Q46 25 53 32 L70 40 Q88 43 90 52 L90 56 L8 56 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M5 56 L92 56 Q93 65 84 65 L12 65 Q5 65 5 56 Z" fill={sole(l.hex)} stroke={l.line} strokeWidth={1.2} />
      <path d="M8 60 L90 60" stroke={l.line} strokeWidth={0.6} opacity={0.5} />
      <path d="M44 32 L52 40 M48 30 L56 37 M52 31 L59 37" stroke={l.line} strokeWidth={1.2} />
      <path d="M26 50 Q44 36 66 46" fill="none" stroke={l.deep} strokeWidth={3} opacity={0.55} />
      <path d="M8 46 Q10 40 18 39" fill="none" stroke={l.line} strokeWidth={1} />
    </>
  );
  return <Pair back={[26, 4]}>{shoe}</Pair>;
}

function Heels(l: Look) {
  const shoe = (
    <>
      <path d="M12 24 Q18 22 22 28 Q34 42 56 44 L86 45 Q97 46 98 52 Q97 57 88 57 L36 57 Q28 57 24 52 Q16 46 12 24 Z"
        fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M13 30 L17 70 L22 70 L24 52" fill={l.deep} stroke={l.line} strokeWidth={1.2} />
      <path d="M24 34 Q40 47 62 47" fill="none" stroke={l.line} strokeWidth={0.9} />
    </>
  );
  return <Pair back={[20, -12]}>{shoe}</Pair>;
}

function Boots(l: Look) {
  const shoe = (
    <>
      <path d="M20 6 L46 6 L47 56 Q62 60 80 66 Q91 70 89 78 L18 78 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M16 78 L91 78 Q91 86 84 86 L18 86 Q16 86 16 78 Z" fill={shade(l.hex, 0.45)} stroke={l.line} strokeWidth={1.2} />
      <path d="M20 12 L46 12 M38 14 L38 54" stroke={l.line} strokeWidth={1} />
    </>
  );
  return <Pair back={[24, -2]}>{shoe}</Pair>;
}

function Flats(l: Look) {
  const shoe = (
    <>
      <path d="M6 44 Q10 36 24 36 Q40 43 60 39 Q85 39 91 49 Q91 56 80 56 L12 56 Q5 54 6 44 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M24 40 Q40 47 60 43" fill="none" stroke={l.deep} strokeWidth={1.4} />
      <path d="M8 52 L88 52" stroke={l.line} strokeWidth={0.6} opacity={0.5} />
    </>
  );
  return <Pair back={[24, -8]}>{shoe}</Pair>;
}

// ---------- bags and accessories ----------

function Bag(l: Look) {
  return (
    <>
      <path d="M27 44 Q30 6 50 6 Q70 6 73 44" fill="none" stroke={l.line} strokeWidth={6.5} />
      <path d="M27 44 Q30 6 50 6 Q70 6 73 44" fill="none" stroke={l.hex} strokeWidth={4.5} />
      <path d="M13 46 Q15 40 22 40 L78 40 Q85 40 87 46 Q91 72 80 88 Q50 96 20 88 Q9 72 13 46 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M17 52 Q50 58 83 52" fill="none" stroke={l.line} strokeWidth={1} />
      <circle cx="27" cy="43" r="2.4" fill={GOLD} />
      <circle cx="73" cy="43" r="2.4" fill={GOLD} />
    </>
  );
}

function Earrings(l: Look) {
  const hoop = (cx: number) => (
    <g key={cx}>
      <ellipse cx={cx} cy="27" rx="13" ry="15" fill="none" stroke={l.line} strokeWidth={9} />
      <ellipse cx={cx} cy="27" rx="13" ry="15" fill="none" stroke={l.hex} strokeWidth={7} />
      <path d={`M${cx - 9} 18 Q${cx - 13} 27 ${cx - 9} 36`} fill="none" stroke="#FFFFFF" strokeWidth={1.6} opacity={0.55} />
    </g>
  );
  return <>{[22, 62].map(hoop)}</>;
}

function Necklace(l: Look) {
  return (
    <>
      <path d="M8 4 Q40 70 72 4" fill="none" stroke={l.hex} strokeWidth={1.6} />
      <path d="M8 4 Q40 70 72 4" fill="none" stroke={l.line} strokeWidth={0.5} strokeDasharray="1 1.4" />
      <circle cx="40" cy="42" r="5" fill={l.hex} stroke={l.line} strokeWidth={1} />
    </>
  );
}

function Watch(l: Look) {
  return (
    <>
      <rect x="17" y="3" width="16" height="90" rx="3" fill={l.fill} stroke={l.line} strokeWidth={1.2} />
      {[12, 20, 72, 80].map((y) => <path key={y} d={`M17 ${y} L33 ${y}`} stroke={l.line} strokeWidth={0.8} />)}
      <rect x="9" y="30" width="32" height="36" rx="5" fill={l.hex} stroke={l.line} strokeWidth={1.4} />
      <rect x="13" y="34" width="24" height="28" rx="2" fill="#FBF9F4" stroke={l.line} strokeWidth={0.8} />
      <path d="M25 48 L25 39 M25 48 L31 51" stroke="#333" strokeWidth={1.2} />
      <rect x="41" y="44" width="3" height="7" rx="1" fill={l.hex} stroke={l.line} strokeWidth={0.6} />
    </>
  );
}

function Bracelet(l: Look) {
  return (
    <>
      {[24, 54].map((cx) => (
        <g key={cx}>
          <ellipse cx={cx} cy="25" rx="17" ry="17" fill="none" stroke={l.line} strokeWidth={6} />
          <ellipse cx={cx} cy="25" rx="17" ry="17" fill="none" stroke={l.hex} strokeWidth={4.2} />
        </g>
      ))}
    </>
  );
}

function Sunglasses(l: Look) {
  const lens = shade(l.hex, 0.55);
  return (
    <>
      <rect x="5" y="8" width="37" height="23" rx="9" fill={lens} stroke={l.hex} strokeWidth={4.5} />
      <rect x="58" y="8" width="37" height="23" rx="9" fill={lens} stroke={l.hex} strokeWidth={4.5} />
      <path d="M42 15 Q50 9 58 15" fill="none" stroke={l.hex} strokeWidth={3.5} />
      <path d="M12 14 L20 14 M65 14 L73 14" stroke="#FFFFFF" strokeWidth={1.4} opacity={0.4} />
    </>
  );
}

function Hat(l: Look) {
  return (
    <>
      <path d="M6 46 Q50 28 94 46 Q50 60 6 46 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M27 40 Q28 6 50 5 Q72 6 73 40 Q50 46 27 40 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M28 34 Q50 40 72 34" fill="none" stroke={l.deep} strokeWidth={3} opacity={0.6} />
    </>
  );
}

function Scarf(l: Look) {
  return (
    <>
      <path d="M10 8 Q32 22 54 8 L58 18 Q32 34 6 18 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      <path d="M18 24 L30 26 L26 92 L12 90 Z M36 26 L48 22 L52 96 L38 96 Z" fill={l.fill} stroke={l.line} strokeWidth={sw} />
      {[13, 16, 19, 22, 25, 39, 42, 45, 48, 51].map((x) => (
        <path key={x} d={`M${x} ${x < 30 ? 91 : 96} L${x} ${x < 30 ? 99 : 103}`} stroke={l.line} strokeWidth={0.9} />
      ))}
    </>
  );
}

function Belt(l: Look) {
  return (
    <>
      <rect x="4" y="9" width="112" height="12" rx="2" fill={l.fill} stroke={l.line} strokeWidth={1.3} />
      <rect x="92" y="5" width="20" height="20" rx="3" fill="none" stroke={GOLD} strokeWidth={3} />
      <path d="M102 15 L114 15" stroke={GOLD} strokeWidth={2} />
      {[60, 70, 80].map((x) => <circle key={x} cx={x} cy="15" r="1.4" fill={l.deep} />)}
    </>
  );
}

const DRAWINGS: Record<GarmentKind, (l: Look) => React.ReactElement> = {
  tshirt: Tshirt, shirt: Shirt, sweater: Sweater, hoodie: Hoodie,
  jacket: Jacket, coat: Coat,
  jeans: Jeans, trousers: Trousers, shorts: Shorts, skirt: Skirt, dress: Dress,
  sneakers: Sneakers, heels: Heels, boots: Boots, flats: Flats,
  bag: Bag, earrings: Earrings, necklace: Necklace, watch: Watch, bracelet: Bracelet,
  sunglasses: Sunglasses, hat: Hat, scarf: Scarf, belt: Belt,
};
