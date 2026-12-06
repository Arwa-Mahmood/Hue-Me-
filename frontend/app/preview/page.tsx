"use client";

import { useEffect } from "react";
import { getToken } from "@/lib/api";
import AppShell from "@/components/AppShell";
import TryOnPreview from "@/components/tryon/TryOnPreview";

// Static Preview (US17): try lipstick, glasses or a clothing colour on your own photo.
export default function PreviewPage() {
  useEffect(() => {
    if (!getToken()) window.location.replace("/login"); // static page in public/auth, so a full navigation
  }, []);

  return (
    <AppShell current="/preview">
        <TryOnPreview />
      </AppShell>
  );
}
