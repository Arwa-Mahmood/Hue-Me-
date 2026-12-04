// Colour-blind modes: "daltonization" filters that shift colours a colour-blind eye can't tell
// apart into ones it can. They are SVG colour matrices applied to the whole page
// (components/accessibility/ColourVisionFilters.tsx + app/accessibility.css).
//
// For each type: correction = I + E * (I - S)
//   S: how that eye sees colours (Machado et al. 2009, full severity, linear RGB)
//   E: moves the lost difference into channels that eye still sees well

import type { ColourVision } from "@/lib/accessibility";

type Matrix = number[][];

const SIMULATION: Record<Exclude<ColourVision, "none">, Matrix> = {
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
};

const RED_GREEN_SHIFT: Matrix = [[0, 0, 0], [0.7, 1, 0], [0.7, 0, 1]];
const BLUE_YELLOW_SHIFT: Matrix = [[1, 0, 0.7], [0, 1, 0.7], [0, 0, 0]];

const SHIFT: Record<Exclude<ColourVision, "none">, Matrix> = {
  protanopia: RED_GREEN_SHIFT,
  deuteranopia: RED_GREEN_SHIFT,
  tritanopia: BLUE_YELLOW_SHIFT,
};

const IDENTITY: Matrix = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];

function multiply(a: Matrix, b: Matrix): Matrix {
  return a.map((row) => b[0].map((_, j) => row.reduce((sum, v, k) => sum + v * b[k][j], 0)));
}

function correction(type: Exclude<ColourVision, "none">): Matrix {
  const lost = IDENTITY.map((row, i) => row.map((v, j) => v - SIMULATION[type][i][j]));
  const shifted = multiply(SHIFT[type], lost);
  return IDENTITY.map((row, i) => row.map((v, j) => v + shifted[i][j]));
}

// The 20 numbers <feColorMatrix type="matrix"> expects (RGB rows, alpha unchanged)
function toFeColorMatrix(m: Matrix): string {
  const rows = m.map((row) => [...row.map((v) => +v.toFixed(4)), 0, 0].join(" "));
  return [...rows, "0 0 0 1 0"].join(" ");
}

export const COLOUR_VISION_FILTERS = (Object.keys(SIMULATION) as Exclude<ColourVision, "none">[]).map(
  (type) => ({ id: `hm-vision-${type}`, values: toFeColorMatrix(correction(type)) })
);
