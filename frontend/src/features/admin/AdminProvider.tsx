"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { api, ApiError, NETWORK_ERROR } from "@/lib/api/client";
import { API_ENABLED } from "@/lib/api/config";
import { ADMIN_SECTIONS, initialAdminState, RECORD_MODULES, ROLES, switchRole, type AdminState, type RecordModuleId, type Role } from "./admin-data";
import pageStyles from "@/components/layout/Page.module.css";
import styles from "./Admin.module.css";

type AdminContextValue = { state: AdminState; setState: Dispatch<SetStateAction<AdminState>> };
const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error("useAdmin is only available inside the admin layout.");
  return value;
}

const LINKS = [{ href: "/admin", label: "Overview" }, ...ADMIN_SECTIONS.map((s) => ({ href: `/admin/${s.id}`, label: s.label }))];

type ServerState = Pick<AdminState, "role" | "records" | "settings" | "activity">;

// API off: keeps the admin demo's data in memory while the admin pages are open. It is never saved, and it never
// touches the customer app's saved data: reloading or leaving the admin pages starts over from the fictional seeds.
// API on: loads the workspace from /api/v1/admin/state for a signed-in staff member and saves each change there.
// The panels keep using the same rules (admin-data.ts) for instant feedback; the server checks them again with the
// staff member's real role, and its answer (ids, activity) replaces the local copy.
export function AdminProvider({ children }: { children: ReactNode }) {
  const [state, setLocal] = useState(initialAdminState);
  const [access, setAccess] = useState<"demo" | "loading" | "ready" | "denied">(API_ENABLED ? "loading" : "demo");
  const [message, setMessage] = useState<string>();
  const current = useRef(state);
  useEffect(() => {
    current.current = state; // the latest state, for working out what a change touched
  }, [state]);

  const load = useCallback(async () => {
    try {
      const server = await api<ServerState>("admin/state");
      setLocal({ ...server, nextId: 1 });
      setAccess("ready");
    } catch (error) {
      setAccess("denied");
      setMessage(error instanceof ApiError ? error.message : NETWORK_ERROR);
    }
  }, []);

  useEffect(() => {
    if (API_ENABLED) void load();
  }, [load]);

  const persist = useCallback(
    async (before: AdminState, after: AdminState) => {
      const calls: Promise<unknown>[] = [];
      for (const id of Object.keys(RECORD_MODULES) as RecordModuleId[]) {
        const known = new Map(before.records[id].map((r) => [r.id, r]));
        for (const record of after.records[id]) {
          const old = known.get(record.id);
          if (!old) calls.push(api(`admin/records/${id}`, { method: "POST", body: { values: record.values } }));
          else if (JSON.stringify(old.values) !== JSON.stringify(record.values)) {
            calls.push(api(`admin/records/${id}/${encodeURIComponent(record.id)}`, { method: "PATCH", body: { values: record.values } }));
          }
        }
      }
      if (JSON.stringify(before.settings) !== JSON.stringify(after.settings)) {
        calls.push(api("admin/settings", { method: "PUT", body: after.settings }));
      }
      if (calls.length === 0) return;
      const results = await Promise.allSettled(calls);
      const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
      setMessage(failed ? (failed.reason instanceof ApiError ? failed.reason.message : NETWORK_ERROR) : undefined);
      await load(); // the server's copy (real ids, activity) replaces the optimistic one, or undoes a refused change
    },
    [load],
  );

  const setState: Dispatch<SetStateAction<AdminState>> = useCallback(
    (action) => {
      const before = current.current;
      const after = typeof action === "function" ? action(before) : action;
      setLocal(after);
      if (API_ENABLED) void persist(before, after);
    },
    [persist],
  );

  if (access === "loading" || access === "denied") {
    return (
      <div className={styles.shell}>
        <p className={styles.banner} role={access === "denied" ? "alert" : "status"}>
          {access === "loading" ? (
            "Loading the admin workspace…"
          ) : (
            <>
              <strong>Staff only.</strong> {message} <Link href="/sign-in">Sign in with a staff account</Link>
            </>
          )}
        </p>
      </div>
    );
  }

  return (
    <AdminContext.Provider value={{ state, setState }}>
      <div className={styles.shell}>
        {API_ENABLED ? (
          <p className={styles.banner}>
            <strong>Admin workspace.</strong> Changes are saved to the GlowNomi server and recorded in Activity. Your role
            is set by an Owner and checked by the server.
            {message ? <> {message}</> : null}
          </p>
        ) : (
          <p className={styles.banner}>
            <strong>Admin demo.</strong> Fictional data, with no sign-in and no real access control. Changes stay in this
            tab until you reload or leave the admin pages, and they never reach the customer app.
          </p>
        )}
        <RolePreview />
        <div className={styles.layout}>
          <AdminNav />
          <div className={styles.content}>{children}</div>
        </div>
      </div>
    </AdminContext.Provider>
  );
}

function RolePreview() {
  const { state, setState } = useAdmin();
  const id = useId();
  const role = ROLES.find((r) => r.id === state.role);
  if (API_ENABLED) {
    return (
      <p className={pageStyles.small}>
        Your role: <strong>{role?.label}</strong>. {role?.summary}
      </p>
    );
  }
  return (
    <div className={pageStyles.row}>
      <div className={pageStyles.field}>
        <label htmlFor={id}>Role preview</label>
        <select
          id={id}
          value={state.role}
          aria-describedby={`${id}-note`}
          onChange={(event) => setState(switchRole(state, event.target.value as Role, new Date().toISOString()))}
        >
          {ROLES.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </div>
      <p id={`${id}-note`} className={pageStyles.small}>
        Preview only: {role?.summary} Roles aren’t checked or enforced anywhere.
      </p>
    </div>
  );
}

function AdminNav() {
  const pathname = usePathname();
  return (
    <nav className={styles.nav} aria-label="Admin sections">
      <ul>
        {LINKS.map((link) => (
          <li key={link.href}>
            <Link href={link.href} aria-current={pathname === link.href ? "page" : undefined}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
