"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import type { ProductDetail } from "@/data/repositories/products";
import { exportModel, MAX_EXPORT_TITLE, PERIODS, type Routine, type RoutineExport as ExportModel } from "@/data/routines";
import { downloadCanvas, drawRoutineImage, type Layout } from "./export-image";
import { focusLater } from "./useRoutine";
import styles from "./Routine.module.css";

const FAILED = "This browser couldn’t create the image, so nothing was downloaded.";
const LAYOUTS: readonly { id: Layout; label: string }[] = [
  { id: "list", label: "List" },
  { id: "cover", label: "Cover" },
];

const periodLabel = (period: string) => PERIODS.find((p) => p.id === period)?.label ?? period;

function leftOutText({ paused, unavailable }: { paused: number; unavailable: number }) {
  const parts = [
    paused > 0 && `${paused} paused ${paused === 1 ? "step" : "steps"}`,
    unavailable > 0 && `${unavailable} ${unavailable === 1 ? "product that’s" : "products that are"} no longer in the catalog`,
  ].filter(Boolean);
  return parts.length > 0 ? `Left out: ${parts.join(" and ")}. ` : "";
}

// Exports the routine as an image made in this browser. Nothing is uploaded and no link is created.
export function RoutineExport({ routine, catalog }: { routine: Routine; catalog: ProductDetail[] }) {
  const [open, setOpen] = useState(false);
  const uid = useId();
  return (
    <section className={styles.stack} aria-labelledby={`${uid}-title`}>
      <h3 id={`${uid}-title`} className={styles.subTitle}>
        Export as an image
      </h3>
      <p className={styles.small}>Make a picture of this routine to keep or share yourself. It’s created in this browser and isn’t uploaded.</p>
      {open ? (
        <ExportPanel
          routine={routine}
          catalog={catalog}
          onClose={() => {
            setOpen(false);
            focusLater(`${uid}-open`);
          }}
        />
      ) : (
        <Button id={`${uid}-open`} variant="secondary" className={styles.start} onClick={() => setOpen(true)}>
          Preview image
        </Button>
      )}
    </section>
  );
}

type PanelProps = { routine: Routine; catalog: ProductDetail[]; onClose: () => void };

type Message = { tone: "success" | "error"; text: string };

// Draws the image again from the model and saves it, so the file always matches what the preview showed.
async function downloadImage(canvas: HTMLCanvasElement | null, model: ExportModel, layout: Layout): Promise<Message> {
  const ok = canvas !== null && drawRoutineImage(canvas, model, layout) && (await downloadCanvas(canvas, "glownomi-routine.png"));
  return ok ? { tone: "success", text: "Your image download has started." } : { tone: "error", text: FAILED };
}

function ExportPanel({ routine, catalog, onClose }: PanelProps) {
  const [title, setTitle] = useState(routine.name);
  const [layout, setLayout] = useState<Layout>("list");
  const [message, setMessage] = useState<Message | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const uid = useId();
  const { model, leftOut } = exportModel(routine, (id) => catalog.find((d) => d.product.id === id)?.product.name, title);
  const titleError = model.title ? undefined : "Enter a title for the image.";

  // Redrawn after every render, so the preview is always exactly the image that would be downloaded.
  useEffect(() => {
    if (canvas.current && model.groups.length > 0) drawRoutineImage(canvas.current, model, layout);
  });

  if (model.groups.length === 0) return <NothingToExport name={routine.name} onClose={onClose} />;
  return (
    <div className={styles.editor}>
      <TextField
        label="Image title"
        hint={`Shown at the top of the image. Up to ${MAX_EXPORT_TITLE} characters.`}
        maxLength={MAX_EXPORT_TITLE}
        value={title}
        autoFocus
        error={titleError}
        onChange={(event) => {
          setTitle(event.target.value);
          setMessage(null);
        }}
      />
      <LayoutChoice name={`${uid}-layout`} layout={layout} onChange={setLayout} />
      <canvas ref={canvas} className={styles.preview} role="img" aria-label={`Preview of the ${layout} image`} aria-describedby={`${uid}-includes`} />
      <ExportIncludes id={`${uid}-includes`} model={model} leftOut={leftOut} />
      <div className={styles.row}>
        <Button onClick={async () => setMessage(await downloadImage(canvas.current, model, layout))} disabled={titleError !== undefined}>
          Download image
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
      <p role="status" className={message?.tone === "error" ? styles.error : undefined}>
        {message?.text}
      </p>
    </div>
  );
}

function NothingToExport({ name, onClose }: { name: string; onClose: () => void }) {
  return (
    <div className={styles.editor}>
      <p>
        There’s nothing to export yet. Add a product to {name} first. Paused steps and products that are no longer in
        the catalog aren’t included.
      </p>
      <Button variant="secondary" className={styles.start} onClick={onClose}>
        Close
      </Button>
    </div>
  );
}

function LayoutChoice({ name, layout, onChange }: { name: string; layout: Layout; onChange: (layout: Layout) => void }) {
  return (
    <fieldset className={styles.days}>
      <legend>Layout</legend>
      <div className={styles.chips}>
        {LAYOUTS.map((option) => (
          <label key={option.id} className={styles.chip}>
            <input type="radio" name={name} checked={layout === option.id} onChange={() => onChange(option.id)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

// States in words exactly what the image shows, before anything is downloaded.
function ExportIncludes({ id, model, leftOut }: { id: string; model: ExportModel; leftOut: { paused: number; unavailable: number } }) {
  return (
    <div id={id} className={styles.includes}>
      <p className={styles.stepName}>This image includes only:</p>
      <ul>
        {model.title ? <li>The title “{model.title}”</li> : null}
        {model.groups.map((group) => (
          <li key={group.period}>
            {periodLabel(group.period)}: {group.products.join(", ")}
          </li>
        ))}
      </ul>
      <p className={styles.small}>
        {leftOutText(leftOut)}It doesn’t include notes, schedules, check-ins, reminder settings, photos or anything about you.
      </p>
    </div>
  );
}
