"use client";

import { SignInButton, UserButton, useAuth, useUser } from "@clerk/nextjs";
import { BarChart3, LogIn } from "lucide-react";
import { useEffect } from "react";
import { AUTH_ENABLED } from "@/lib/auth";
import { useToday } from "@/lib/clock";
import { mergeStats, readCloud, sameStats } from "@/lib/cloud";
import { useStore } from "@/lib/storage";

/** "Entrar" when signed out, the account avatar (with a link to the stats page) when signed in. */
export function AccountButton() {
  return AUTH_ENABLED ? <ClerkAccountButton /> : null;
}

function ClerkAccountButton() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) return <span className="account-slot" aria-hidden />;

  if (!isSignedIn) {
    return (
      <SignInButton mode="modal">
        <button type="button" className="icon-button account-signin">
          <LogIn size={18} strokeWidth={1.5} aria-hidden />
          <span className="account-label">Entrar</span>
        </button>
      </SignInButton>
    );
  }

  return (
    <span className="account-slot">
      <UserButton>
        <UserButton.MenuItems>
          <UserButton.Link label="Suas estatísticas" labelIcon={<BarChart3 size={16} strokeWidth={1.5} />} href="/perfil" />
        </UserButton.MenuItems>
      </UserButton>
    </span>
  );
}

/** Sign-in prompt used on the stats page. */
export function SignInPrompt({ label = "Entrar ou criar conta" }: { label?: string }) {
  if (!AUTH_ENABLED) return null;
  return (
    <SignInButton mode="modal">
      <button type="button" className="btn">
        <LogIn size={18} strokeWidth={1.5} aria-hidden />
        {label}
      </button>
    </SignInButton>
  );
}

/**
 * Keeps the compact copy of the player's stats in their Clerk account up to date,
 * so they follow them to other devices. Renders nothing.
 */
export function CloudSync() {
  return AUTH_ENABLED ? <ClerkCloudSync /> : null;
}

function ClerkCloudSync() {
  const { user, isLoaded } = useUser();
  const store = useStore();
  const today = useToday();

  useEffect(() => {
    if (!isLoaded || !user || !store || !today) return;
    const cloud = readCloud(user.unsafeMetadata);
    const next = mergeStats(cloud, store, today);
    if (sameStats(cloud, next)) return;
    // updateMetadata deep-merges, so the profile fields saved next to the stats are left alone.
    // Recent days that fell out of the window are removed by setting them to null.
    const dropped = Object.fromEntries(
      Object.keys(cloud?.recent ?? {})
        .filter((combo) => !(combo in next.recent))
        .map((combo) => [combo, null]),
    );
    const patch = { ...next, recent: { ...dropped, ...next.recent } };
    const timer = setTimeout(() => {
      user.updateMetadata({ unsafeMetadata: { cravado: patch } }).catch(() => {
        // Offline or rate limited: the next change tries again, and nothing local is lost.
      });
    }, 800);
    return () => clearTimeout(timer);
  }, [isLoaded, user, store, today]);

  return null;
}
