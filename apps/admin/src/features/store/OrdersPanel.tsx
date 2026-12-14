import { useState } from "react";
import { Button, EmptyState, StatusPill, useToast } from "@mimelie/design-system";
import type { Order } from "../../types";
import { ADMIN_KEYS, useAction, useResource } from "../../api/hooks";
import { dateTime, money } from "../../api/client";
import { DataTable, RowActions, Section } from "../../components/shared";
import { FormModal, type FormValues } from "../../components/FormModal";

const errorMessage = (cause: unknown) =>
  cause instanceof Error ? cause.message : "Não foi possível concluir.";

const statusLabel: Record<string, string> = {
  PENDING_PAYMENT: "Aguardando PIX",
  PAID: "Pago",
  INVOICED: "Recibo emitido",
  READY_TO_SHIP: "Pronto para envio",
  SHIPPED: "Enviado",
  DELIVERED: "Entregue",
  CANCELED: "Cancelado",
  REFUNDED: "Reembolsado",
};

const statusTone = (status: string): "green" | "red" | "orange" | "blue" | "neutral" => {
  if (status === "PAID" || status === "DELIVERED") return "green";
  if (status === "CANCELED" || status === "REFUNDED") return "red";
  if (status === "SHIPPED" || status === "READY_TO_SHIP") return "blue";
  if (status === "PENDING_PAYMENT") return "orange";
  return "neutral";
};

export function OrdersPanel() {
  const orders = useResource<Order>(ADMIN_KEYS.orders, "/v1/admin/orders");
  const action = useAction("/v1/admin/orders", ADMIN_KEYS.orders);
  const { showToast } = useToast();
  const [shipping, setShipping] = useState<Order | null>(null);

  const run = (order: Order, name: "paid" | "cancel", body?: unknown) => {
    action.mutate(
      { id: order.id, action: name, body },
      {
        onSuccess: () =>
          showToast({
            title: name === "paid" ? "Pedido marcado como pago." : "Pedido cancelado.",
            tone: "success",
          }),
        onError: (cause) => showToast({ title: "Falha na ação", description: errorMessage(cause), tone: "error" }),
      },
    );
  };

  const ship = (values: FormValues) => {
    if (!shipping) return;
    action.mutate(
      {
        id: shipping.id,
        action: "ship",
        body: {
          trackingCode: values.trackingCode,
          service: values.service || undefined,
        },
      },
      {
        onSuccess: () => {
          setShipping(null);
          showToast({ title: "Envio registrado.", tone: "success" });
        },
        onError: (cause) => showToast({ title: "Falha ao registrar envio", description: errorMessage(cause), tone: "error" }),
      },
    );
  };

  const data = orders.data ?? [];
  return (
    <Section
      eyebrow="Loja própria"
      title="Pedidos"
      description="Pedidos criados no checkout. O PIX é confirmado manualmente pela equipe."
    >
      {data.length ? (
        <DataTable head={["Pedido", "Cliente", "Itens", "Total", "Status", "Data", "Ações"]}>
          {data.map((order) => (
            <tr key={order.id}>
              <td className="px-2 py-3">
                <strong className="block text-sm">{order.number}</strong>
                <span className="font-mono text-[10px] text-ink/45">{order.id.slice(0, 8)}</span>
              </td>
              <td className="max-w-[220px] px-2 py-3 text-xs">
                {order.customerName}
                <span className="block text-[10px] text-ink/45">{order.customerEmail}</span>
              </td>
              <td className="max-w-[280px] px-2 py-3 text-xs text-ink/60">
                {order.items.map((item) => `${item.quantity}× ${item.name}`).join(", ")}
              </td>
              <td className="px-2 py-3 text-xs font-semibold">{money(order.total)}</td>
              <td className="px-2 py-3">
                <StatusPill tone={statusTone(order.status)}>{statusLabel[order.status] ?? order.status}</StatusPill>
              </td>
              <td className="px-2 py-3 text-[11px] text-ink/55">{dateTime(order.createdAt)}</td>
              <td className="px-2 py-3">
                <RowActions>
                  {order.status === "PENDING_PAYMENT" ? (
                    <Button size="sm" onClick={() => run(order, "paid")}>
                      Marcar pago
                    </Button>
                  ) : null}
                  {order.status === "PAID" ? (
                    <Button size="sm" variant="secondary" onClick={() => setShipping(order)}>
                      Enviar
                    </Button>
                  ) : null}
                  {order.status === "PENDING_PAYMENT" || order.status === "PAID" ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (!window.confirm(`Cancelar o pedido ${order.number}? O estoque volta.`)) return;
                        run(order, "cancel");
                      }}
                    >
                      Cancelar
                    </Button>
                  ) : null}
                </RowActions>
              </td>
            </tr>
          ))}
        </DataTable>
      ) : (
        <EmptyState title="Nenhum pedido ainda" description="Pedidos do checkout aparecem aqui." />
      )}

      <FormModal
        open={Boolean(shipping)}
        title={`Enviar ${shipping?.number ?? "pedido"}`}
        description="O código de rastreio fica visível para o cliente na página do pedido."
        fields={[
          { name: "trackingCode", label: "Código de rastreio", required: true },
          { name: "service", label: "Serviço", placeholder: "Correios, transportadora…" },
        ]}
        onClose={() => setShipping(null)}
        onSubmit={ship}
        pending={action.isPending}
        submitLabel="Registrar envio"
      />
    </Section>
  );
}
