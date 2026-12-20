"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import {
  AVOID_OPTIONS,
  CONCERN_OPTIONS,
  describeProfile,
  EMPTY_PROFILE,
  hasPreferences,
  INTERESTS,
  parseBeautyProfile,
  SKIN_TYPES,
  type BeautyProfile,
  type Option,
} from "@/data/profile";
import type { SkinType } from "@/data/types";
import type { WriteResult } from "@/lib/storage/saved-data";
import { updateSavedData, useSavedDataStatus } from "@/lib/storage/useSavedData";
import styles from "@/components/layout/Page.module.css";

export type ProfileState =
  | { state: "loading" }
  | { state: "unreadable" }
  | { state: "ready"; profile: BeautyProfile; canSave: boolean };

export function useBeautyProfile(): ProfileState {
  const status = useSavedDataStatus();
  if (status.state === "loading") return { state: "loading" };
  if (status.state === "invalid" || status.state === "newer") return { state: "unreadable" };
  if (status.state !== "ready") return { state: "ready", profile: { ...EMPTY_PROFILE }, canSave: status.state === "empty" };
  const profile = parseBeautyProfile(status.saved.data.beautyProfile);
  return profile ? { state: "ready", profile, canSave: true } : { state: "unreadable" };
}

// One write that keeps every other saved slice; a failed write leaves storage unchanged.
export const saveBeautyProfile = (profile: BeautyProfile): WriteResult =>
  updateSavedData((data) => ({ ...data, beautyProfile: profile }));

const UNREADABLE = "Your saved data can’t be read. Use the notice at the top of the page to reset it.";

export function BeautyPreferences() {
  const state = useBeautyProfile();
  if (state.state === "loading") return <p className={styles.small}>Loading your preferences…</p>;
  if (state.state === "unreadable") return <p>{UNREADABLE}</p>;
  return <PreferencesForm initial={state.profile} canSave={state.canSave} />;
}

type Group = "concerns" | "avoid" | "interests";

function PreferencesForm({ initial, canSave }: { initial: BeautyProfile; canSave: boolean }) {
  const [profile, setProfile] = useState(initial);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  function toggle(group: Group, id: string) {
    const list: readonly string[] = profile[group];
    const next = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    setProfile({ ...profile, [group]: next } as BeautyProfile);
  }

  function save(next: BeautyProfile, done: string) {
    const ok = saveBeautyProfile(next) === "ok";
    setMessage({ ok, text: ok ? done : "This browser couldn’t save your preferences, so nothing changed." });
    if (ok) setProfile(next);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    save(profile, "Preferences saved in this browser.");
  }

  return (
    <form className={styles.form} noValidate onSubmit={submit}>
      {canSave ? null : <p className={styles.notice}>Saving is off in this browser, so preferences can’t be kept.</p>}
      <SkinTypeField value={profile.skinType} onChange={(skinType) => setProfile({ ...profile, skinType })} />
      <Choices legend="Concerns" options={CONCERN_OPTIONS} chosen={profile.concerns} onToggle={(id) => toggle("concerns", id)} />
      <Choices legend="Ingredients to avoid" hint={AVOID_HINT} options={AVOID_OPTIONS} chosen={profile.avoid} onToggle={(id) => toggle("avoid", id)} />
      <Choices legend="Interests" options={INTERESTS} chosen={profile.interests} onToggle={(id) => toggle("interests", id)} />
      <p className={styles.small}>
        Everything is optional and kept in this browser only. These preferences don’t change Finder results, and nothing
        here is a recommendation or a skin assessment.
      </p>
      <div className={styles.row}>
        <Button type="submit" disabled={!canSave}>
          Save preferences
        </Button>
        <Button variant="secondary" disabled={!canSave} onClick={() => save({ ...EMPTY_PROFILE }, "Preferences cleared.")}>
          Clear preferences
        </Button>
      </div>
      <p role="status" className={message?.ok === false ? styles.error : styles.status}>
        {message?.text}
      </p>
    </form>
  );
}

const AVOID_HINT = "Only the illustrative ingredient flags tool can use this list, and only when you ask it to.";

function SkinTypeField({ value, onChange }: { value?: SkinType; onChange: (value: SkinType | undefined) => void }) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label htmlFor={id}>Skin type</label>
      <select id={id} value={value ?? ""} onChange={(event) => onChange((event.target.value || undefined) as SkinType | undefined)}>
        <option value="">Prefer not to say</option>
        {SKIN_TYPES.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
    </div>
  );
}

type ChoicesProps = { legend: string; hint?: string; options: readonly Option[]; chosen: readonly string[]; onToggle: (id: string) => void };

function Choices({ legend, hint, options, chosen, onToggle }: ChoicesProps) {
  return (
    <fieldset className={styles.fieldset}>
      <legend>{legend}</legend>
      {hint ? <p className={styles.small}>{hint}</p> : null}
      <div className={styles.chips}>
        {options.map((option) => (
          <label key={option.id} className={styles.chip}>
            <input type="checkbox" checked={chosen.includes(option.id)} onChange={() => onToggle(option.id)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// The saved preferences as a short summary, with a link to change them.
export function PreferencesSummary() {
  const state = useBeautyProfile();
  if (state.state === "loading") return <p className={styles.small}>Loading your preferences…</p>;
  if (state.state === "unreadable") return <p>{UNREADABLE}</p>;
  const set = hasPreferences(state.profile);
  return (
    <>
      {set ? (
        <dl className={styles.facts}>
          {describeProfile(state.profile).map((row) => (
            <div key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>You haven’t set any beauty preferences yet.</p>
      )}
      <p>
        <Link href="/account#beauty-preferences">{set ? "Edit your beauty preferences" : "Set your beauty preferences"}</Link>
      </p>
    </>
  );
}
