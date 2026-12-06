"use client";

import { useEffect } from "react";
import { getToken } from "@/lib/api";
import AppTopBar from "@/components/AppTopBar";
import TryOnPreview from "@/components/tryon/TryOnPreview";
import "../dashboard/dashboard.css";

// Static Preview (US17): try lipstick, glasses or a clothing colour on your own photo.
export default function PreviewPage() {
  useEffect(() => {
    if (!getToken()) window.location.replace("/login"); // static page in public/auth, so a full navigation
  }, []);

  return (
    <div className="db-page">
      <AppTopBar current="/preview" />
      <main className="db-container">
        <TryOnPreview />
      </main>
    </div>
  );
}
