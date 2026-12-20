"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import styles from "./Tabs.module.css";

export type TabItem = {
  id: string;
  label: string;
  content: ReactNode;
};

type TabsProps = {
  label: string;
  tabs: readonly TabItem[];
  defaultTabId?: string;
  onChange?: (tabId: string) => void;
  /** Screen-specific styles that replace the default look of the tab strip, tabs and panels. */
  classNames?: { list?: string; tab?: string; panel?: string; row?: string };
  /** Shown beside the tab strip, in one row with it (such as action links). */
  aside?: ReactNode;
};

// WAI-ARIA tabs with automatic activation: arrow keys, Home and End move between tabs; only the selected tab is tabbable.
export function Tabs({ label, tabs, defaultTabId, onChange, classNames, aside }: TabsProps) {
  const baseId = useId();
  const [chosenId, setChosenId] = useState(defaultTabId);
  // Follow a default that changes from outside (such as a restored or linked Finder tab).
  const [lastDefault, setLastDefault] = useState(defaultTabId);
  if (defaultTabId !== lastDefault) {
    setLastDefault(defaultTabId);
    setChosenId(defaultTabId);
  }
  const selectedId = tabs.some((tab) => tab.id === chosenId) ? chosenId : tabs[0]?.id;
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());

  function select(tabId: string, moveFocus: boolean) {
    setChosenId(tabId);
    onChange?.(tabId);
    if (moveFocus) tabRefs.current.get(tabId)?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = tabs.length - 1;
    const targets: Record<string, number> = {
      ArrowRight: index === last ? 0 : index + 1,
      ArrowLeft: index === 0 ? last : index - 1,
      Home: 0,
      End: last,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    select(tabs[target].id, true);
  }

  const tablistElement = (
    <div role="tablist" aria-label={label} className={classNames?.list ?? styles.list}>
      {tabs.map((tab, index) => {
        const selected = tab.id === selectedId;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              if (node) tabRefs.current.set(tab.id, node);
              else tabRefs.current.delete(tab.id);
            }}
            type="button"
            role="tab"
            id={`${baseId}-tab-${tab.id}`}
            aria-selected={selected}
            aria-controls={`${baseId}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            className={classNames?.tab ?? styles.tab}
            onClick={() => select(tab.id, false)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className={styles.tabs}>
      {aside ? (
        <div className={classNames?.row}>
          {tablistElement}
          {aside}
        </div>
      ) : (
        tablistElement
      )}
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          hidden={tab.id !== selectedId}
          tabIndex={0}
          className={classNames?.panel ?? styles.panel}
        >
          {tab.content}
        </div>
      ))}
    </div>
  );
}
