"use client";

import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ExplorePanel } from "./ExplorePanel";
import type { NavLink } from "./nav-links";
import styles from "./NavMenu.module.css";

// "hover" menus close when the mouse leaves; "toggle" menus (click, tap or keyboard) stay open until dismissed.
type OpenedBy = "hover" | "toggle" | null;

// Announces which menu opened, so any other open menu closes and panels never overlap.
const MENU_OPEN_EVENT = "glownomi:nav-menu-open";
// The prototype keeps Explore open briefly after the pointer leaves, so the gap above its panel can be crossed.
const HOVER_CLOSE_DELAY_MS = 300;
const TOOLS_PANEL_WIDTH = 244;
const VIEWPORT_MARGIN = 8;

// Explore draws its own category browser (ExplorePanel); Tools lists `links`.
type NavMenuProps =
  | { label: string; variant: "explore"; liveCategoryIds?: readonly string[] | null }
  | { label: string; variant: "tools"; links: readonly NavLink[] };

// Disclosure navigation (a button that shows a list of links), not an ARIA menu: Tab moves through the links.
export function NavMenu(props: NavMenuProps) {
  const { label, variant } = props;
  const links = props.variant === "tools" ? props.links : [];
  const [openedBy, setOpenedBy] = useState<OpenedBy>(null);
  const [toolsPosition, setToolsPosition] = useState<CSSProperties>();
  const open = openedBy !== null;
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  function openMenu(kind: "hover" | "toggle") {
    window.clearTimeout(closeTimer.current);
    window.dispatchEvent(new CustomEvent(MENU_OPEN_EVENT, { detail: panelId }));
    setOpenedBy(kind);
  }

  function close() {
    window.clearTimeout(closeTimer.current);
    setOpenedBy(null);
  }

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) close();
    };
    const closeWhenAnotherOpens = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== panelId) close();
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    window.addEventListener("popstate", close); // browser Back and Forward
    window.addEventListener(MENU_OPEN_EVENT, closeWhenAnotherOpens);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      window.removeEventListener("popstate", close);
      window.removeEventListener(MENU_OPEN_EVENT, closeWhenAnotherOpens);
    };
  }, [open, panelId]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  // The Tools panel hangs from the trigger and stays inside the viewport, like the prototype's tools-menu.js.
  useLayoutEffect(() => {
    if (!open || variant !== "tools") return;
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.left, window.innerWidth - TOOLS_PANEL_WIDTH - VIEWPORT_MARGIN));
      setToolsPosition({ left, top: rect.bottom });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, variant]);

  const linkList = (
    <ul className={styles.toolsList}>
      {links.map((link) => (
        <li key={link.href}>
          <Link href={link.href} className={styles.link} onClick={close}>
            {link.icon ? (
              <span className={styles.icon} aria-hidden="true">
                {link.icon}
              </span>
            ) : null}
            <span className={styles.text}>
              <strong>{link.label}</strong>
              {link.description ? <small>{link.description}</small> : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      ref={rootRef}
      className={styles[variant]}
      onPointerEnter={(event) => {
        if (event.pointerType !== "mouse") return;
        window.clearTimeout(closeTimer.current);
        if (!open) openMenu("hover");
      }}
      onPointerLeave={(event) => {
        // Keep it open while keyboard focus is inside, so a pointer leaving never strands a keyboard user.
        const focusInside = rootRef.current?.contains(document.activeElement) ?? false;
        if (event.pointerType !== "mouse" || openedBy !== "hover" || focusInside) return;
        if (variant === "explore") closeTimer.current = window.setTimeout(close, HOVER_CLOSE_DELAY_MS);
        else close();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) {
          close();
          buttonRef.current?.focus();
        }
      }}
      onBlur={(event) => {
        // Close when keyboard focus moves elsewhere. A null relatedTarget (such as a tap in Safari) is left to the pointer handler.
        const next = event.relatedTarget;
        if (next && !event.currentTarget.contains(next)) close();
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          buttonRef.current?.focus(); // Safari doesn't focus a clicked button, so Escape (handled above) would never arrive
          if (openedBy === "toggle") close();
          else openMenu("toggle");
        }}
      >
        {label} <span className={styles.chevron} aria-hidden="true">⌄</span>
      </button>
      {variant === "explore" ? (
        <div id={panelId} className={styles.megaPanel} hidden={!open}>
          <div className={styles.megaHeading}>
            <p>Discover beauty</p>
            <button
              type="button"
              className={styles.megaClose}
              aria-label="Close menu"
              onClick={() => {
                close();
                buttonRef.current?.focus();
              }}
            >
              ×
            </button>
          </div>
          {open ? (
            <ExplorePanel onNavigate={close} liveCategoryIds={props.variant === "explore" ? props.liveCategoryIds : null} />
          ) : null}
        </div>
      ) : (
        <div id={panelId} className={styles.toolsPanel} style={toolsPosition} hidden={!open}>
          {linkList}
          <Link href="/tools" className={styles.toolsAll} onClick={close}>
            Explore all skin tools ↗
          </Link>
        </div>
      )}
    </div>
  );
}
