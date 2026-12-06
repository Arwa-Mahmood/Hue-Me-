"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { getToken } from "@/lib/api";
import AppShell from "@/components/AppShell";
import TryOnPreview from "@/components/tryon/TryOnPreview";

// Try on (US17): try your recommended lipsticks, frames, colours and outfits on your own photo.
// Other pages link here with something already picked (?kind=&hex=&name=, see lib/tryOnLink.ts).
export default function PreviewPage() {
  useEffect(() => {
    if (!getToken()) window.location.replace("/login"); // static page in public/auth, so a full navigation
  }, []);

  return (
    <AppShell current="/preview">
      {/* the picked item comes from the URL, which is only known in the browser */}
      <Suspense fallback={<p className="app-card app-pad app-muted" role="status">Loading…</p>}>
        <TryOnFromLink />
      </Suspense>
    </AppShell>
  );
}

// A new pick in the link (e.g. "Try on" pressed on another page) starts the try-on fresh with
// that item, even when Next.js kept this page's old state. The photo is kept (lib/selfie.ts).
function TryOnFromLink() {
  return <TryOnPreview key={useSearchParams().toString()} />;
}
