"use client";

import Link from "next/link";
import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { Tabs } from "@/components/ui/Tabs";
import { TextField } from "@/components/ui/TextField";
import { focusFirstInvalid } from "@/lib/focus";
import {
  canEdit,
  formatTime,
  INTEGRATIONS,
  log,
  RECORD_MODULES,
  roleLabel,
  saveSettings,
  SETTINGS_EDITORS,
  type Activity,
  type AdminSectionId,
  type Errors,
  type RecordModuleId,
} from "./admin-data";
import { useAdmin } from "./AdminProvider";
import { AdminRecords } from "./AdminRecords";
import pageStyles from "@/components/layout/Page.module.css";
import styles from "./Admin.module.css";

export function AdminOverview() {
  const { state } = useAdmin();
  const { records } = state;
  const stats = [
    { label: "Products", value: records.products.length, href: "/admin/catalog" },
    { label: "Imports to review", value: records.imports.filter((r) => r.values.status === "Pending").length, href: "/admin/catalog" },
    { label: "Customers", value: records.customers.length, href: "/admin/customers" },
    { label: "Content items", value: records.content.length, href: "/admin/content" },
    { label: "Team members", value: records.team.length, href: "/admin/team" },
  ];
  return (
    <>
      <ul className={pageStyles.cards} aria-label="Demo totals">
        {stats.map((stat) => (
          <li key={stat.label} className={pageStyles.panel}>
            <span className={styles.stat}>{stat.value}</span>
            <Link href={stat.href}>{stat.label}</Link>
          </li>
        ))}
      </ul>
      <section className={pageStyles.panel} aria-labelledby="recent-activity-title">
        <h2 id="recent-activity-title" className={pageStyles.panelTitle}>
          Recent activity
        </h2>
        <ActivityList items={state.activity.slice(0, 5)} />
        <p>
          <Link href="/admin/activity">All activity</Link>
        </p>
      </section>
    </>
  );
}

const CATALOG_AREAS: readonly RecordModuleId[] = ["products", "brands", "categories", "ingredients", "imports"];

export function AdminCatalog() {
  const tabs = CATALOG_AREAS.map((id) => ({ id, label: RECORD_MODULES[id].title, content: <AdminRecords moduleId={id} /> }));
  return <Tabs label="Catalog areas" tabs={tabs} />;
}

function RoleNotice({ what }: { what: string }) {
  const { state } = useAdmin();
  return (
    <p className={pageStyles.notice}>
      Previewing as {roleLabel(state.role)}: this role can’t change {what}. Roles aren’t enforced; this only shows the idea.
    </p>
  );
}

export function AdminIntegrations() {
  const { state, setState } = useAdmin();
  const [message, setMessage] = useState("");
  const editable = canEdit(state.role, SETTINGS_EDITORS);

  function preview(name: string) {
    setState(log(state, "Integrations", `Previewed connecting “${name}”: nothing was connected`, new Date().toISOString()));
    setMessage(`Preview only: no connection to ${name} was made and no credentials were requested.`);
  }

  return (
    <section className={pageStyles.stack} aria-label="Integrations">
      <p>None of these services are connected in this prototype. Connecting one would need real accounts, credentials and an owner decision.</p>
      {editable ? null : <RoleNotice what="integrations" />}
      <div className={styles.tableWrap} role="region" aria-label="Integrations table" tabIndex={0}>
        <table className={pageStyles.table}>
          <caption>Services a later version could connect</caption>
          <thead>
            <tr>
              <th scope="col">Service</th>
              <th scope="col">Purpose</th>
              <th scope="col">Status</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {INTEGRATIONS.map((service) => (
              <tr key={service.id}>
                <th scope="row">{service.name}</th>
                <td>{service.purpose}</td>
                <td>Not connected</td>
                <td>
                  <Button variant="secondary" disabled={!editable} aria-label={`Preview connect ${service.name}`} onClick={() => preview(service.name)}>
                    Preview connect
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p role="status" className={pageStyles.status}>
        {message}
      </p>
    </section>
  );
}

export function AdminSettings() {
  const { state, setState } = useAdmin();
  const [values, setValues] = useState(state.settings);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState("");
  const editable = canEdit(state.role, SETTINGS_EDITORS);
  const set = (key: keyof typeof values) => (value: string) => setValues({ ...values, [key]: value });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = saveSettings(state, values, new Date().toISOString());
    setErrors(result.errors);
    setMessage("");
    if (Object.keys(result.errors).length > 0) return focusFirstInvalid(event.currentTarget);
    setState(result.state);
    setValues(result.state.settings);
    setMessage("Settings saved for this demo session. Nothing changed outside the admin demo.");
  }

  return (
    <form className={pageStyles.form} noValidate aria-label="Platform settings" onSubmit={submit}>
      {editable ? null : <RoleNotice what="settings" />}
      {errors.form ? (
        <p role="alert" className={pageStyles.error}>
          {errors.form}
        </p>
      ) : null}
      <TextField label="Site name" value={values.siteName} error={errors.siteName} onChange={(e) => set("siteName")(e.target.value)} />
      <TextField label="Support email" type="email" value={values.supportEmail} error={errors.supportEmail} onChange={(e) => set("supportEmail")(e.target.value)} />
      <TextField
        label="Announcement (optional)"
        hint="Up to 140 characters. It isn’t shown to customers in this demo."
        value={values.announcement}
        error={errors.announcement}
        onChange={(e) => set("announcement")(e.target.value)}
      />
      <MaintenanceField value={values.maintenance} onChange={set("maintenance")} />
      <Button type="submit" className={pageStyles.buttonLink} disabled={!editable}>
        Save settings
      </Button>
      <p role="status" className={pageStyles.status}>
        {message}
      </p>
    </form>
  );
}

function MaintenanceField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <div className={pageStyles.field}>
      <label htmlFor={id}>Maintenance mode</label>
      <select id={id} value={value} aria-describedby={`${id}-hint`} onChange={(e) => onChange(e.target.value)}>
        <option value="Off">Off</option>
        <option value="On">On</option>
      </select>
      <p id={`${id}-hint`} className={pageStyles.small}>
        Preview only: the customer app is never taken offline.
      </p>
    </div>
  );
}

export function AdminActivity() {
  const { state } = useAdmin();
  const id = useId();
  const [area, setArea] = useState("");
  const areas = [...new Set(state.activity.map((a) => a.area))].sort();
  return (
    <section className={pageStyles.stack} aria-label="Activity log">
      <p>Every change made in this admin demo session, newest first. The log is fictional and kept only until you reload.</p>
      <div className={pageStyles.field}>
        <label htmlFor={id}>Area</label>
        <select id={id} value={area} onChange={(e) => setArea(e.target.value)}>
          <option value="">All areas</option>
          {areas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
      </div>
      <ActivityList items={state.activity.filter((a) => !area || a.area === area)} />
    </section>
  );
}

function ActivityList({ items }: { items: readonly Activity[] }) {
  if (items.length === 0) return <p>No activity yet.</p>;
  return (
    <ol className={`${pageStyles.plainList} ${pageStyles.stack}`} aria-label="Activity entries">
      {items.map((a) => (
        <li key={a.id}>
          <span className={pageStyles.small}>
            {formatTime(a.at)} · {a.who} · {a.area}
          </span>
          <br />
          {a.text}
        </li>
      ))}
    </ol>
  );
}

// The view for each admin section; the route passes only the section id.
export function AdminSection({ id }: { id: AdminSectionId }) {
  switch (id) {
    case "catalog":
      return <AdminCatalog />;
    case "memberships":
      return (
        <>
          <AdminRecords moduleId="plans" />
          <p className={pageStyles.small}>
            Feature entitlements stay TBD. See the <Link href="/premium">Premium preview</Link>.
          </p>
        </>
      );
    case "integrations":
      return <AdminIntegrations />;
    case "settings":
      return <AdminSettings />;
    case "activity":
      return <AdminActivity />;
    default:
      return <AdminRecords moduleId={id} />;
  }
}
