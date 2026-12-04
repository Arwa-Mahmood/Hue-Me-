import { COLOUR_VISION_FILTERS } from "@/lib/colourVision";

// Hidden SVG holding the colour-blind filters that app/accessibility.css points to
export default function ColourVisionFilters() {
  return (
    <svg aria-hidden="true" width="0" height="0" style={{ position: "absolute" }}>
      <defs>
        {COLOUR_VISION_FILTERS.map((f) => (
          <filter key={f.id} id={f.id}>
            <feColorMatrix type="matrix" values={f.values} />
          </filter>
        ))}
      </defs>
    </svg>
  );
}
