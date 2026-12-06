"use client";

import Link from "next/link";
import type { Profile } from "@/lib/profile";
import type { ProfileStatus } from "./useProfile";

// Shows loading / offline / "set up your profile" until there is a profile to show.
export default function ProfileGate({
  status,
  profile,
  children,
}: {
  status: ProfileStatus;
  profile: Profile | null;
  children: (profile: Profile) => React.ReactNode;
}) {
  if (status === "loading") {
    return <p className="app-card app-pad app-muted" role="status">Loading your profile…</p>;
  }
  if (status === "offline") {
    return (
      <p className="app-card app-pad app-error" role="alert">
        Can&apos;t reach the server right now, so your profile can&apos;t be shown. Try again in a moment.
      </p>
    );
  }
  if (!profile) {
    return (
      <section className="app-card app-pad">
        <h2 className="app-h2">Find your colour season</h2>
        <p className="app-muted">
          Pick your skin shade and undertone, and we&apos;ll work out which colours suit you best.
        </p>
        <Link href="/me" className="app-button">Set up my profile</Link>
      </section>
    );
  }
  return <>{children(profile)}</>;
}
