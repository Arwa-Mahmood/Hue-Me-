"use client";

import { useEffect } from "react";

// /colour on its own goes to the results page
export default function ColourIndex() {
  useEffect(() => { window.location.replace("/colour/results"); }, []);
  return null;
}
