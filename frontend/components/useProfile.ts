"use client";

import { useEffect, useState } from "react";
import { ApiError, auth, clearSession, getToken } from "@/lib/api";
import { Profile, profileApi } from "@/lib/profile";

export type ProfileStatus = "loading" | "ready" | "offline";

// Loads the logged-in user and their colour profile. Sends logged-out users to /login.
// profile is null when the user hasn't saved one yet.
export function useProfile() {
  const [name, setName] = useState("");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [status, setStatus] = useState<ProfileStatus>("loading");

  useEffect(() => {
    if (!getToken()) {
      window.location.replace("/login"); // static page in public/auth, so a full navigation
      return;
    }
    Promise.all([auth.me(), profileApi.get()])
      .then(([me, saved]) => {
        setName(localStorage.getItem("user_name") || me.email.split("@")[0]);
        setProfile(saved);
        setStatus("ready");
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
          window.location.replace("/login");
          return;
        }
        setName(localStorage.getItem("user_name") || "");
        setStatus("offline");
      });
  }, []);

  return { name, profile, status };
}
