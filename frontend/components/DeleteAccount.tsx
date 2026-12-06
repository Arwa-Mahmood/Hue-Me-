"use client";

import { FormEvent, useState } from "react";
import { auth, clearSession } from "@/lib/api";
import { setSelfie } from "@/lib/selfie";

// What this account left in the browser, besides the session itself (clearSession)
const DEVICE_KEYS = ["hueme_profile", "hueme_outfits", "accessibility"];

// Delete Account (US5, FR5): asks for the password, then removes the account and all its data.
// Styles are in app/me/page.tsx, with the other .me- classes.
export default function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setOpen(false);
    setPassword("");
    setError(null);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setDeleting(true);
    setError(null);
    try {
      await auth.deleteAccount(password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete your account");
      setDeleting(false);
      return;
    }
    await setSelfie(null); // wait for it, or leaving the page could cut the removal short
    clearSession();
    DEVICE_KEYS.forEach((k) => localStorage.removeItem(k));
    window.location.replace("/login"); // static page in public/auth, so a full navigation
  };

  if (!open) {
    return (
      <button type="button" className="me-logout me-delete-open" onClick={() => setOpen(true)}>
        Delete Account
      </button>
    );
  }

  return (
    <form className="me-delete" onSubmit={submit} aria-labelledby="me-delete-title">
      <h2 className="me-delete-title" id="me-delete-title">Delete your account?</h2>
      <p className="me-muted">
        This permanently deletes your account, profile, wardrobe, outfits, history and preferences. It can&apos;t be undone.
      </p>
      <label className="me-delete-field">
        <span>Enter your password to confirm</span>
        <input
          type="password"
          className="me-input"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={deleting}
          autoFocus
          required
        />
      </label>
      {error && <p className="me-note me-error" role="alert">{error}</p>}
      <div className="me-delete-actions">
        <button type="submit" className="me-delete-confirm" disabled={deleting || !password}>
          {deleting ? "Deleting..." : "Delete my account"}
        </button>
        <button type="button" className="me-delete-cancel" onClick={close} disabled={deleting}>
          Cancel
        </button>
      </div>
    </form>
  );
}
