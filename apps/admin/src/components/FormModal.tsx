import { useEffect, useState } from "react";
import { Field, Input, Modal, Select, Textarea, Button } from "@mimelie/design-system";
import { toLocalInput } from "../api/client";

export type FieldConfig = {
  name: string;
  label: string;
  kind?: "text" | "textarea" | "number" | "select" | "date" | "money" | "checkbox" | "url";
  options?: Array<{ value: string; label: string }>;
  required?: boolean;
  hint?: string;
  placeholder?: string;
  full?: boolean;
  min?: number;
  max?: number;
  step?: string;
};

export type FormValues = Record<string, string | boolean>;

function initialValues(fields: FieldConfig[], initial?: Record<string, unknown>): FormValues {
  const values: FormValues = {};
  for (const field of fields) {
    const raw = initial?.[field.name];
    if (field.kind === "checkbox") {
      values[field.name] = raw == null ? true : Boolean(raw);
    } else if (field.kind === "date") {
      values[field.name] = typeof raw === "string" || raw instanceof Date ? toLocalInput(raw as string) : "";
    } else if (field.kind === "money") {
      values[field.name] = raw == null ? "" : (Number(raw) / 100).toFixed(2).replace(".", ",");
    } else {
      values[field.name] = raw == null ? "" : String(raw);
    }
  }
  return values;
}

export function FormModal({
  open,
  title,
  description,
  fields,
  initial,
  onSubmit,
  onClose,
  pending,
  submitLabel = "Salvar",
}: {
  open: boolean;
  title: string;
  description?: string;
  fields: FieldConfig[];
  initial?: Record<string, unknown>;
  onSubmit: (values: FormValues) => void;
  onClose: () => void;
  pending: boolean;
  submitLabel?: string;
}) {
  const [values, setValues] = useState<FormValues>(() => initialValues(fields, initial));
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setValues(initialValues(fields, initial));
      setError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, JSON.stringify(initial)]);

  const set = (name: string, value: string | boolean) => {
    setValues((current) => ({ ...current, [name]: value }));
  };

  const submit = () => {
    const missing = fields.find((field) => field.required && !values[field.name]);
    if (missing) {
      setError(`Preencha ${missing.label}.`);
      return;
    }
    setError("");
    onSubmit(values);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" type="button" onClick={onClose} disabled={pending}>
            Cancelar
          </Button>
          <Button type="button" onClick={submit} disabled={pending}>
            {pending ? "Salvando…" : submitLabel}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {fields.map((field) => {
          const className = field.full || field.kind === "textarea" ? "sm:col-span-2" : "";
          const value = values[field.name];
          if (field.kind === "checkbox") {
            return (
              <label className={`flex items-center gap-2 text-sm ${className}`} key={field.name}>
                <input
                  checked={Boolean(value)}
                  onChange={(event) => set(field.name, event.target.checked)}
                  type="checkbox"
                />
                {field.label}
              </label>
            );
          }
          if (field.kind === "select") {
            return (
              <Field className={className} key={field.name} label={field.label}>
                <Select
                  onChange={(event) => set(field.name, event.target.value)}
                  value={String(value ?? "")}
                >
                  <option value="">Selecione…</option>
                  {field.options?.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </Field>
            );
          }
          if (field.kind === "textarea") {
            return (
              <Field className={className} key={field.name} label={field.label}>
                <Textarea
                  onChange={(event) => set(field.name, event.target.value)}
                  placeholder={field.placeholder}
                  value={String(value ?? "")}
                />
              </Field>
            );
          }
          return (
            <Field className={className} hint={field.hint} key={field.name} label={field.label}>
              <Input
                min={field.min}
                max={field.max}
                onChange={(event) => set(field.name, event.target.value)}
                placeholder={field.placeholder}
                step={field.step ?? (field.kind === "money" || field.kind === "number" ? "0.01" : undefined)}
                type={field.kind === "date" ? "datetime-local" : field.kind === "number" || field.kind === "money" ? "text" : field.kind === "url" ? "url" : "text"}
                value={String(value ?? "")}
              />
            </Field>
          );
        })}
      </div>
      {error ? (
        <p className="mt-4 rounded-[14px] border border-danger/15 bg-danger-soft px-3.5 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
