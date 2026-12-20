import type { Metadata } from "next";
import { productRepository } from "@/data/repositories/products";
import { RoutineApp } from "@/features/routine/RoutineApp";
import styles from "@/features/routine/Routine.module.css";

export const metadata: Metadata = { title: "My Routine" };

type Search = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

// Routines live in this browser's storage, so they're read on the client; the URL can pick the tab, routine and step.
export default async function RoutinePage({ searchParams }: { searchParams: Promise<Search> }) {
  const [params, catalog] = await Promise.all([searchParams, productRepository.listDetails()]);
  const [tab, routine, step] = [one(params.tab), one(params.routine), one(params.step)];
  return (
    <div className={styles.page}>
      {/* A new link to /routine starts fresh, so its tab, routine and step apply even when coming from /routine. */}
      <RoutineApp key={`${tab}|${routine}|${step}`} catalog={catalog} initialTab={tab} routineParam={routine} stepParam={step} />
    </div>
  );
}
