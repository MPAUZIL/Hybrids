"use client";

import { FEATURE_CATEGORIES, type PhysicalFeatures } from "@/lib/phase-a/types";

const TITLES: Record<(typeof FEATURE_CATEGORIES)[number], string> = {
  parts: "Parts",
  materials: "Materials",
  colours: "Colours",
  textures: "Textures",
};

/** Step 16: live table of the object's physical features (a UI component, not chat text). */
export default function FeaturesTable({ features, updating }: { features: PhysicalFeatures; updating?: boolean }) {
  return (
    <div className={`pa-table ${updating ? "updating" : ""}`} aria-live="polite">
      {FEATURE_CATEGORIES.map((cat) => (
        <div className="pa-row" key={cat}>
          <div className="pa-row-title">{TITLES[cat]}</div>
          <div className="pa-cells">
            {features[cat].length === 0 && <span className="pa-empty">—</span>}
            {features[cat].map((f, i) => (
              <figure className="pa-cell" key={`${cat}-${i}-${f.label}`}>
                {cat === "colours" ? (
                  <span className="swatch" style={{ background: f.hex }} title={f.hex} />
                ) : f.thumbnailUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={f.thumbnailUrl} alt={f.label} />
                ) : (
                  <span className="swatch" />
                )}
                <figcaption>{f.label}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
