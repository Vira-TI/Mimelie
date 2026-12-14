import type { ReactNode } from "react";
import { Button, Card, Modal, PanelHeader } from "@mimelie/design-system";

export function Section({
  eyebrow,
  title,
  description,
  action,
  children,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="p-5 sm:p-6">
      <PanelHeader eyebrow={eyebrow} title={title} description={description} action={action} />
      <div className="mt-5">{children}</div>
    </Card>
  );
}

export function DataTable({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="-mx-1 overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line">
            {head.map((label) => (
              <th className="whitespace-nowrap px-2 py-2 text-[10px] font-semibold uppercase tracking-[.12em] text-ink/42" key={label}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-line/70">{children}</tbody>
      </table>
    </div>
  );
}

export function EmptyRow({ colSpan, children }: { colSpan: number; children: ReactNode }) {
  return (
    <tr>
      <td className="px-2 py-10 text-center text-sm text-ink/50" colSpan={colSpan}>
        {children}
      </td>
    </tr>
  );
}

export function RowActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center justify-end gap-1.5">{children}</div>;
}

export function CrudModal({
  open,
  title,
  description,
  onClose,
  onSubmit,
  pending,
  children,
  submitLabel,
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  onSubmit: () => void;
  pending: boolean;
  children: ReactNode;
  submitLabel: string;
}) {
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
          <Button type="button" onClick={onSubmit} disabled={pending}>
            {pending ? "Salvando…" : submitLabel}
          </Button>
        </>
      }
    >
      <form
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {children}
      </form>
    </Modal>
  );
}

export function Thumb({ src, alt }: { src?: string; alt: string }) {
  if (!src) {
    return <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-subtle text-xs font-bold text-ink/40">{alt.slice(0, 1)}</span>;
  }
  return <img alt={alt} className="h-10 w-10 shrink-0 rounded-xl object-cover" src={src} />;
}
