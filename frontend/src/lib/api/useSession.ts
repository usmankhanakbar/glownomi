"use client";

import { useEffect, useState } from "react";
import { getSession, onSessionChange, type Session } from "./client";
import { API_ENABLED } from "./config";

/** The signed-in session, or null while loading (and always null when the API is off). */
export function useSession(): Session | null {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    if (!API_ENABLED) return;
    let active = true;
    const stop = onSessionChange((next) => active && setSession(next));
    getSession()
      .then((next) => active && setSession(next))
      .catch(() => active && setSession({ authenticated: false, user: null }));
    return () => {
      active = false;
      stop();
    };
  }, []);
  return session;
}
