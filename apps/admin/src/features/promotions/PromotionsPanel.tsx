import { useState } from "react";
import { Button, EmptyState, StatusPill, useToast } from "@mimelie/design-system";
import type { PromoCategory, PromoProduct, Promotion, PromotionStatus } from "../../types";
import {
  ADMIN_KEYS,
  useAction,
  useDeleteResource,
  useResource,
  useSaveResource,
} from "../../api/hooks";
import { centsToReais, dateTime, fromLocalInput, money, reaisToCents } from "../../api/client";
import { DataTable, EmptyRow, RowActions, Section } from "../../components/shared";
import { FormModal, type FormValues } from "../../components/FormModal";

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Não foi possível concluir.";

const statusTone: Record<PromotionStatus, "green" | "orange" | "neutral"> = {
  PUBLISHED: "green",
  DRAFT: "neutral",
  EXPIRED: "orange",
};

const statusLabel: Record<PromotionStatus, string> = {
  PUBLISHED: "Publicada",
  DRAFT: "Rascunho",
  EXPIRED: "Expirada",
};

export function PromotionsPanel() {
  const promotions = useResource<Promotion>(ADMIN_KEYS.promotions, "/v1/admin/promotions");
  const products = useResource<PromoProduct>(ADMIN_KEYS.products, "/v1/admin/products");
  const categories = useResource<PromoCategory>(ADMIN_KEYS.categories, "/v1/admin/categories");
  const save = useSaveResource("/v1/admin/promotions", ADMIN_KEYS.promotions);
  const remove = useDeleteResource("/v1/admin/promotions", ADMIN_KEYS.promotions);
  const action = useAction("/v1/admin/promotions", ADMIN_KEYS.promotions);
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Promotion | null>(null);
  const [filter, setFilter] = useState<"ALL" | PromotionStatus>("ALL");

  const submit = (values: FormValues) => {
    save.mutate(
      {
        id: editing?.id,
        body: {
          title: values.title,
          description: values.description ?? "",
          currentPriceCents: reaisToCents(String(values.currentPrice)),
          originalPriceCents: values.originalPrice ? reaisToCents(String(values.originalPrice)) : undefined,
          discountPercent: values.discountPercent ? Number(values.discountPercent) : undefined,
          couponCode: values.couponCode || undefined,
          status: values.status || "DRAFT",
          startsAt: fromLocalInput(String(values.startsAt)),
          endsAt: fromLocalInput(String(values.endsAt)),
          productId: values.productId,
          overridePriceCents: values.overridePrice ? reaisToCents(String(values.overridePrice)) : undefined,
          overrideUrl: values.overrideUrl || undefined,
          ...(editing ? {} : { slug: values.slug || undefined }),
        },
      },
      {
        onSuccess: () => {
          setOpen(false);
          setEditing(null);
          showToast({ title: editing ? "Promoção atualizada." : "Promoção criada.", tone: "success" });
        },
        onError: (cause) => showToast({ title: "Falha ao salvar", description: errorMessage(cause), tone: "error" }),
      },
    );
  };

  const runAction = (promotion: Promotion, name: "publish" | "unpublish") => {
    action.mutate(
      { id: promotion.id, action: name },
      {
        onSuccess: () =>
          showToast({
            title: name === "publish" ? "Promoção publicada." : "Promoção voltou para rascunho.",
            tone: "success",
          }),
        onError: (cause) => showToast({ title: "Falha na ação", description: errorMessage(cause), tone: "error" }),
      },
    );
  };

  const data = (promotions.data ?? []).filter((item) => filter === "ALL" || item.status === filter);
  return (
    <Section
      eyebrow="Curadoria"
      title="Promoções"
      description="Rascunhos não aparecem no site. Publicadas aparecem enquanto estiverem dentro do período."
      action={
        <Button size="sm" onClick={() => { setEditing(null); setOpen(true); }}>
          Nova promoção
        </Button>
      }
    >
      <div className="mb-4 flex flex-wrap gap-1.5">
        {(["ALL", "PUBLISHED", "DRAFT", "EXPIRED"] as const).map((value) => (
          <button
            className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${filter === value ? "bg-ink text-paper" : "bg-surface-subtle text-ink/60 hover:text-ink"}`}
            key={value}
            onClick={() => setFilter(value)}
            type="button"
          >
            {value === "ALL" ? "Todas" : statusLabel[value]}
          </button>
        ))}
      </div>

      {data.length ? (
        <DataTable head={["Promoção", "Produto", "Preço", "Status", "Período", "Cliques", "Ações"]}>
          {data.map((promotion) => (
            <tr key={promotion.id}>
              <td className="max-w-[280px] px-2 py-3">
                <strong className="block text-sm">{promotion.title}</strong>
                <span className="font-mono text-[10px] text-ink/45">/promocoes/{promotion.slug}</span>
                {promotion.publicUrl ? (
                  <a className="mt-1 block text-[10px] font-semibold text-brand" href={promotion.publicUrl} rel="noreferrer" target="_blank">
                    Abrir no site ↗
                  </a>
                ) : null}
              </td>
              <td className="px-2 py-3 text-xs">
                {promotion.product?.name ?? "—"}
                <span className="mt-0.5 block text-[10px] text-ink/45">{promotion.category?.name ?? ""}</span>
              </td>
              <td className="px-2 py-3 text-xs">
                <strong>{money(promotion.currentPriceCents)}</strong>
                {promotion.originalPriceCents ? (
                  <span className="block text-[10px] text-ink/45 line-through">{money(promotion.originalPriceCents)}</span>
                ) : null}
              </td>
              <td className="px-2 py-3">
                <StatusPill tone={statusTone[promotion.status]}>{statusLabel[promotion.status]}</StatusPill>
              </td>
              <td className="px-2 py-3 text-[11px] text-ink/60">
                {dateTime(promotion.startsAt)}
                <span className="block">até {dateTime(promotion.endsAt)}</span>
              </td>
              <td className="px-2 py-3 text-xs font-semibold">{promotion.clicks}</td>
              <td className="px-2 py-3">
                <RowActions>
                  <Button size="sm" variant="secondary" onClick={() => { setEditing(promotion); setOpen(true); }}>
                    Editar
                  </Button>
                  {promotion.status === "PUBLISHED" ? (
                    <Button size="sm" variant="ghost" onClick={() => runAction(promotion, "unpublish")}>
                      Despublicar
                    </Button>
                  ) : (
                    <Button size="sm" variant="ghost" onClick={() => runAction(promotion, "publish")}>
                      Publicar
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      if (!window.confirm(`Excluir a promoção “${promotion.title}”?`)) return;
                      remove.mutate(promotion.id, {
                        onSuccess: () => showToast({ title: "Promoção excluída.", tone: "success" }),
                        onError: (cause) => showToast({ title: "Falha ao excluir", description: errorMessage(cause), tone: "error" }),
                      });
                    }}
                  >
                    Excluir
                  </Button>
                </RowActions>
              </td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <EmptyState title="Nenhuma promoção neste filtro" description="Crie uma promoção a partir de um produto promocional." />
      )}

      <FormModal
        open={open}
        title={editing ? "Editar promoção" : "Nova promoção"}
        description="A publicação usa o horário de início e fim para aparecer no site."
        fields={[
          { name: "title", label: "Título", required: true, full: true },
          { name: "slug", label: "Slug (opcional)", placeholder: "curva-de-caramelo-30" },
          {
            name: "productId",
            label: "Produto",
            kind: "select",
            required: true,
            options: (products.data ?? []).map((item) => ({ value: item.id, label: item.name })),
          },
          { name: "description", label: "Descrição", kind: "textarea", full: true },
          { name: "currentPrice", label: "Preço atual (R$)", kind: "money", required: true },
          { name: "originalPrice", label: "Preço original (R$)", kind: "money" },
          { name: "discountPercent", label: "Desconto (%)", kind: "number", hint: "Deixe vazio para calcular" },
          { name: "couponCode", label: "Cupom" },
          {
            name: "status",
            label: "Status",
            kind: "select",
            options: [
              { value: "DRAFT", label: "Rascunho" },
              { value: "PUBLISHED", label: "Publicada" },
              { value: "EXPIRED", label: "Expirada" },
            ],
          },
          { name: "startsAt", label: "Início", kind: "date", required: true },
          { name: "endsAt", label: "Fim", kind: "date", required: true },
          { name: "overridePrice", label: "Preço vigente na promoção (R$)", kind: "money" },
          { name: "overrideUrl", label: "URL alternativa (opcional)", kind: "url", full: true },
        ]}
        initial={
          editing
            ? {
                ...editing,
                currentPrice: editing.currentPriceCents,
                originalPrice: editing.originalPriceCents,
                overridePrice: editing.overridePriceCents,
              }
            : {
                status: "DRAFT",
                startsAt: new Date().toISOString(),
                endsAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
              }
        }
        onClose={() => setOpen(false)}
        onSubmit={submit}
        pending={save.isPending}
      />

      {!products.data?.length ? (
        <p className="mt-4 text-xs text-amber">Cadastre um produto promocional antes de criar a promoção.</p>
      ) : null}
      {editing ? (
        <p className="mt-4 text-[11px] text-ink/45">
          Preço atual salvo: {centsToReais(editing.currentPriceCents)} · {editing.clicks} clique(s)
        </p>
      ) : null}
    </Section>
  );
}
