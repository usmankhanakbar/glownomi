"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/TextField";
import { focusFirstInvalid } from "@/lib/focus";
import {
  canEdit,
  filterRecords,
  RECORD_MODULES,
  roleLabel,
  saveRecord,
  type AdminRecord,
  type Errors,
  type Field,
  type RecordModule,
  type RecordModuleId,
} from "./admin-data";
import { useAdmin } from "./AdminProvider";
import pageStyles from "@/components/layout/Page.module.css";
import styles from "./Admin.module.css";

// One admin area: a searchable, filterable table with add and edit forms over the in-memory demo data.
export function AdminRecords({ moduleId }: { moduleId: RecordModuleId }) {
  const { state } = useAdmin();
  const spec = RECORD_MODULES[moduleId];
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [editing, setEditing] = useState<string | null>(null); // a record id, "new" or nothing
  const [message, setMessage] = useState("");
  const editable = canEdit(state.role, spec.editors);
  const records = state.records[moduleId];

  function open(id: string) {
    setEditing(id);
    setMessage("");
  }

  return (
    <section className={pageStyles.stack} aria-label={spec.title}>
      <p>{spec.summary}</p>
      {editable ? null : (
        <p className={pageStyles.notice}>
          Previewing as {roleLabel(state.role)}: this role can’t change {spec.title.toLowerCase()}. Roles aren’t enforced;
          this only shows the idea.
        </p>
      )}
      <Toolbar spec={spec} query={query} filter={filter} editable={editable} onQuery={setQuery} onFilter={setFilter} onAdd={() => open("new")} />
      {editing ? (
        <RecordForm
          key={editing}
          spec={spec}
          record={records.find((r) => r.id === editing)}
          onCancel={() => setEditing(null)}
          onSaved={(text) => {
            setEditing(null);
            setMessage(text);
          }}
        />
      ) : null}
      <RecordTable spec={spec} records={filterRecords(spec, records, query, filter)} total={records.length} editable={editable} onEdit={open} />
      <p role="status" className={pageStyles.status}>
        {message}
      </p>
    </section>
  );
}

type ToolbarProps = {
  spec: RecordModule;
  query: string;
  filter: string;
  editable: boolean;
  onQuery: (value: string) => void;
  onFilter: (value: string) => void;
  onAdd: () => void;
};

function Toolbar({ spec, query, filter, editable, onQuery, onFilter, onAdd }: ToolbarProps) {
  const id = useId();
  const filterField = spec.fields.find((f) => f.key === spec.filter);
  return (
    <div className={styles.toolbar}>
      <TextField type="search" label={`Search ${spec.title.toLowerCase()}`} value={query} onChange={(e) => onQuery(e.target.value)} />
      {filterField ? (
        <div className={pageStyles.field}>
          <label htmlFor={id}>Filter by {filterField.label.toLowerCase()}</label>
          <select id={id} value={filter} onChange={(e) => onFilter(e.target.value)}>
            <option value="">All</option>
            {filterField.options?.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      {spec.canCreate ? (
        <Button disabled={!editable} onClick={onAdd}>
          Add {spec.singular}
        </Button>
      ) : null}
    </div>
  );
}

type FormProps = { spec: RecordModule; record?: AdminRecord; onCancel: () => void; onSaved: (text: string) => void };

function RecordForm({ spec, record, onCancel, onSaved }: FormProps) {
  const { state, setState } = useAdmin();
  const nameKey = spec.fields[0].key;
  const [values, setValues] = useState(() => record?.values ?? Object.fromEntries(spec.fields.map((f) => [f.key, f.options?.[0] ?? ""])));
  const [errors, setErrors] = useState<Errors>({});

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = saveRecord(state, spec.id, values, record?.id, new Date().toISOString());
    setErrors(result.errors);
    if (Object.keys(result.errors).length > 0) return focusFirstInvalid(event.currentTarget);
    setState(result.state);
    onSaved(`${record ? "Saved" : "Added"} ${spec.singular} “${values[nameKey].trim()}”.`);
  }

  return (
    <form className={pageStyles.form} noValidate aria-label={record ? `Edit ${record.values[nameKey]}` : `Add ${spec.singular}`} onSubmit={submit}>
      {!record && spec.createNote ? <p className={pageStyles.small}>{spec.createNote}</p> : null}
      {errors.form ? (
        <p role="alert" className={pageStyles.error}>
          {errors.form}
        </p>
      ) : null}
      {spec.fields.map((field, index) => (
        <RecordField
          key={field.key}
          field={field}
          value={values[field.key] ?? ""}
          error={errors[field.key]}
          autoFocus={index === 0}
          onChange={(value) => setValues({ ...values, [field.key]: value })}
        />
      ))}
      <div className={pageStyles.row}>
        <Button type="submit">{record ? "Save changes" : `Save ${spec.singular}`}</Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

type FieldProps = { field: Field; value: string; error?: string; autoFocus: boolean; onChange: (value: string) => void };

function RecordField({ field, value, error, autoFocus, onChange }: FieldProps) {
  const id = useId();
  if (field.kind === "text" || field.kind === "email") {
    return <TextField label={field.label} type={field.kind} value={value} error={error} autoFocus={autoFocus} onChange={(e) => onChange(e.target.value)} />;
  }
  const shared = { id, value, autoFocus, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined };
  return (
    <div className={pageStyles.field}>
      <label htmlFor={id}>{field.label}</label>
      {field.kind === "select" ? (
        <select {...shared} onChange={(e) => onChange(e.target.value)}>
          {field.options?.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      ) : (
        <textarea {...shared} rows={3} onChange={(e) => onChange(e.target.value)} />
      )}
      {error ? (
        <p id={`${id}-error`} className={pageStyles.error}>
          {error}
        </p>
      ) : null}
    </div>
  );
}

type TableProps = { spec: RecordModule; records: AdminRecord[]; total: number; editable: boolean; onEdit: (id: string) => void };

function RecordTable({ spec, records, total, editable, onEdit }: TableProps) {
  const [first, ...rest] = spec.fields;
  return (
    <div className={styles.tableWrap} role="region" aria-label={`${spec.title} table`} tabIndex={0}>
      <table className={pageStyles.table}>
        <caption>
          Showing {records.length} of {total}
        </caption>
        <thead>
          <tr>
            {spec.fields.map((f) => (
              <th key={f.key} scope="col">
                {f.label}
              </th>
            ))}
            <th scope="col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {records.map((r) => (
            <tr key={r.id}>
              <th scope="row">{r.values[first.key]}</th>
              {rest.map((f) => (
                <td key={f.key}>{r.values[f.key] || "None"}</td>
              ))}
              <td>
                <Button variant="secondary" disabled={!editable} aria-label={`Edit ${r.values[first.key]}`} onClick={() => onEdit(r.id)}>
                  Edit
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {records.length === 0 ? <p>Nothing matches your search.</p> : null}
    </div>
  );
}
