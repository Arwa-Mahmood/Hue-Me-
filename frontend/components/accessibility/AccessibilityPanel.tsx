"use client";

import { COLOUR_VISION_OPTIONS, FONT_SCALE, Theme } from "@/lib/accessibility";
import { SaveStatus, useAccessibility } from "./AccessibilityProvider";
import "./AccessibilityPanel.css";

const STATUS_TEXT: Record<SaveStatus, string> = {
  idle: "Changes apply straight away and are saved to your account.",
  saving: "Saving…",
  saved: "Saved to your account.",
  error: "Couldn't save. Your changes still apply on this device.",
};

// Text size, day/night, high contrast and colour-blind mode. Every change applies at once.
export default function AccessibilityPanel() {
  const { settings, update, reset, status } = useAccessibility();
  const { font_scale, theme, high_contrast, colour_vision } = settings;

  const changeTextSize = (step: number) => {
    const next = font_scale + step * FONT_SCALE.step;
    update({ font_scale: Math.min(FONT_SCALE.max, Math.max(FONT_SCALE.min, next)) });
  };

  return (
    <div className="a11y-panel">
      <div className="a11y-row">
        <div className="a11y-text">
          <span className="a11y-label" id="a11y-size">Text size</span>
          <span className="a11y-hint">Makes everything bigger or smaller</span>
        </div>
        <div className="a11y-stepper" role="group" aria-labelledby="a11y-size">
          <button
            type="button"
            onClick={() => changeTextSize(-1)}
            disabled={font_scale <= FONT_SCALE.min}
            aria-label="Smaller text"
          >
            A−
          </button>
          <output aria-live="polite">{font_scale}%</output>
          <button
            type="button"
            onClick={() => changeTextSize(1)}
            disabled={font_scale >= FONT_SCALE.max}
            aria-label="Bigger text"
          >
            A+
          </button>
        </div>
      </div>

      <div className="a11y-row">
        <div className="a11y-text">
          <span className="a11y-label" id="a11y-theme">Theme</span>
          <span className="a11y-hint">Night is easier on the eyes in the dark</span>
        </div>
        <div className="a11y-segment" role="radiogroup" aria-labelledby="a11y-theme">
          {(["day", "night"] as Theme[]).map((option) => (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={theme === option}
              onClick={() => update({ theme: option })}
            >
              {option === "day" ? "Day" : "Night"}
            </button>
          ))}
        </div>
      </div>

      <div className="a11y-row">
        <div className="a11y-text">
          <span className="a11y-label" id="a11y-contrast">High contrast</span>
          <span className="a11y-hint">Solid backgrounds, stronger text and borders</span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={high_contrast}
          aria-labelledby="a11y-contrast"
          className="a11y-switch"
          onClick={() => update({ high_contrast: !high_contrast })}
        >
          <span className="a11y-knob" />
        </button>
      </div>

      <div className="a11y-row a11y-stacked">
        <div className="a11y-text">
          <span className="a11y-label" id="a11y-vision">Colour-blind mode</span>
          <span className="a11y-hint">Adjusts colours so similar shades are easier to tell apart</span>
        </div>
        <div className="a11y-options" role="radiogroup" aria-labelledby="a11y-vision">
          {COLOUR_VISION_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={colour_vision === option.value}
              onClick={() => update({ colour_vision: option.value })}
            >
              <span>{option.label}</span>
              <span className="a11y-option-hint">{option.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="a11y-footer">
        <span className="a11y-status" role="status">{STATUS_TEXT[status]}</span>
        <button type="button" className="a11y-reset" onClick={reset}>
          Reset to default
        </button>
      </div>
    </div>
  );
}
