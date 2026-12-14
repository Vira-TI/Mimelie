import { Button, MetricCard, StatusPill, ThemeToggle } from "@mimelie/design-system";
import { useOverview } from "../../api/hooks";
import { money } from "../../api/client";
import { Section } from "../../components/shared";

export function OverviewPanel() {
  const overview = useOverview();
  const data = overview.data;
  return (
    <div className="grid gap-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Promoções publicadas" value={data?.published ?? "—"} detail={`${data?.promotions ?? 0} no total`} tone="brand" icon="tag" />
        <MetricCard label="Produtos promocionais" value={data?.products ?? "—"} detail={`${data?.categories ?? 0} categorias · ${data?.links ?? 0} links`} tone="info" icon="folder" />
        <MetricCard label="Pedidos" value={data?.orders ?? "—"} detail={`${data?.pendingOrders ?? 0} aguardando PIX`} tone="success" icon="activity" />
        <MetricCard label="Newsletter" value={data?.subscribers ?? "—"} detail="inscritos" icon="send" />
      </div>
      <Section eyebrow="Operação" title="Como publicar uma promoção">
        <ol className="grid gap-2 text-sm leading-6 text-ink/70">
          <li><strong>1.</strong> Cadastre o link de afiliado da loja parceira.</li>
          <li><strong>2.</strong> Crie a categoria e o produto promocional, ligando os dois ao link.</li>
          <li><strong>3.</strong> Crie a promoção com preço, período e cupom. Publique.</li>
          <li><strong>4.</strong> Confira no site público. Cada clique no botão é contado.</li>
        </ol>
        <div className="mt-5 flex flex-wrap gap-2">
          <a className="text-xs font-semibold text-brand underline-offset-4 hover:underline" href="/promocoes" rel="noreferrer" target="_blank">
            Abrir site de promoções ↗
          </a>
          <StatusPill tone="neutral">MongoDB · Bun · Elysia</StatusPill>
        </div>
      </Section>
    </div>
  );
}

export function AdminToolbar({ onSignOut, pending }: { onSignOut: () => void; pending: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <a className="hidden rounded-[14px] px-2 py-2 text-xs font-semibold text-ink/60 hover:text-ink sm:block" href="/promocoes" rel="noreferrer" target="_blank">
        Ver site
      </a>
      <ThemeToggle />
      <Button size="sm" variant="secondary" onClick={onSignOut} disabled={pending}>
        {pending ? "Saindo…" : "Sair"}
      </Button>
    </div>
  );
}

export function formatOrderTotal(total: number) {
  return money(total);
}
