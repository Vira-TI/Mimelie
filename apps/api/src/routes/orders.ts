import { Elysia } from "elysia";
import { z } from "zod";
import { checkoutSchema } from "@mimelie/contracts";
import { calculateDiscount } from "@mimelie/domain";
import type { AppConfig } from "../config";
import type { Database, Order, OrderItem, StoreProduct } from "../types";
import { isAdminRequest } from "../auth";
import { badRequest, conflict, notFound, readJson, unauthorized } from "../http";
import { decryptSecret, encryptSecret, randomToken, sha256 } from "../crypto";
import { newId, now } from "../helpers";
import { buildPixPayload } from "../pix";
import { quoteShipping } from "../shipping";

type OrderDeps = { db: Database; config: AppConfig };

function requireAdmin(request: Request, config: AppConfig): void {
  if (!isAdminRequest(request, config)) throw unauthorized();
}

function serializeOrder(order: Order) {
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    currency: order.currency,
    subtotal: order.subtotalCents,
    discount: order.discountCents,
    shipping: order.shippingCents,
    total: order.totalCents,
    customerEmail: order.customerEmail,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    shippingAddress: order.shippingAddress,
    createdAt: order.createdAt,
    items: order.items.map((item) => ({
      id: item.id,
      sku: item.sku,
      name: item.name,
      quantity: item.quantity,
      unitPrice: item.unitPriceCents,
      total: item.totalCents,
    })),
    payment: {
      method: order.payment.method,
      status: order.payment.status,
      amount: order.payment.amountCents,
      paidAt: order.payment.paidAt ?? null,
      pix: order.payment.pix ?? null,
    },
    shipment: order.shipment,
  };
}

function orderNumber(): string {
  return `WEB-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

async function findVariantContext(
  db: Database,
  variantIds: string[],
): Promise<Map<string, { product: StoreProduct; variant: StoreProduct["variants"][number] }>> {
  const products = await db.storeProducts
    .find({ status: "ACTIVE", "variants.id": { $in: variantIds } })
    .toArray();
  const context = new Map<string, { product: StoreProduct; variant: StoreProduct["variants"][number] }>();
  for (const product of products) {
    for (const variant of product.variants) {
      if (variantIds.includes(variant.id) && variant.active) {
        context.set(variant.id, { product, variant });
      }
    }
  }
  return context;
}

async function decrementStock(db: Database, items: Array<{ productId: string; variantId: string; quantity: number }>): Promise<string[]> {
  const changed: string[] = [];
  for (const item of items) {
    const result = await db.storeProducts.updateOne(
      {
        _id: item.productId,
        variants: { $elemMatch: { id: item.variantId, stock: { $gte: item.quantity } } },
      },
      { $inc: { "variants.$.stock": -item.quantity }, $set: { updatedAt: now() } },
    );
    if (result.modifiedCount !== 1) {
      for (const variantId of changed) {
        const previous = items.find((entry) => entry.variantId === variantId);
        if (previous) {
          await db.storeProducts.updateOne(
            { _id: previous.productId, "variants.id": previous.variantId },
            { $inc: { "variants.$.stock": previous.quantity } },
          );
        }
      }
      throw conflict("O estoque mudou durante a compra. Tente novamente.");
    }
    changed.push(item.variantId);
  }
  return changed;
}

async function restoreStock(db: Database, order: Order): Promise<void> {
  for (const item of order.items) {
    const product = await db.storeProducts.findOne({ "variants.id": item.variantId });
    if (product) {
      await db.storeProducts.updateOne(
        { _id: product.id, "variants.id": item.variantId },
        { $inc: { "variants.$.stock": item.quantity }, $set: { updatedAt: now() } },
      );
    }
  }
}

export function registerOrderRoutes(app: Elysia, deps: OrderDeps) {
  app.post("/v1/orders/checkout", async ({ request }) => {
    const input = await readJson(request, checkoutSchema);
    const idempotencyKey = request.headers.get("idempotency-key");
    if (!idempotencyKey || idempotencyKey.length < 12) {
      throw badRequest("Idempotency-Key inválida.");
    }

    const previous = await deps.db.orders.findOne({ "payment.idempotencyKey": idempotencyKey });
    if (previous) {
      const accessToken = previous.payment.accessTokenCiphertext
        ? await decryptSecret(previous.payment.accessTokenCiphertext, deps.config.sessionSecret)
        : "";
      return {
        order: serializeOrder(previous),
        accessToken,
        pix: previous.payment.pix ?? null,
      };
    }

    const variantIds = [...new Set(input.items.map((item) => item.variantId))];
    const context = await findVariantContext(deps.db, variantIds);
    if (context.size !== variantIds.length) throw conflict("Um produto não está mais disponível.");

    const lines = input.items.map((requested) => {
      const entry = context.get(requested.variantId);
      if (!entry) throw conflict("Um produto não está mais disponível.");
      if (entry.variant.stock < requested.quantity) {
        throw conflict(`Estoque insuficiente para ${entry.product.name}.`);
      }
      return {
        productId: entry.product.id,
        variant: entry.variant,
        product: entry.product,
        quantity: requested.quantity,
        totalCents: entry.variant.priceCents * requested.quantity,
      };
    });

    const subtotalCents = lines.reduce((sum, line) => sum + line.totalCents, 0);
    let discountCents = 0;
    if (input.couponCode) {
      const coupon = await deps.db.coupons.findOne({
        code: input.couponCode.toUpperCase(),
        active: true,
        startsAt: { $lte: now() },
        endsAt: { $gte: now() },
        minimumCents: { $lte: subtotalCents },
      });
      if (coupon) {
        discountCents = calculateDiscount(subtotalCents, coupon.kind, coupon.value);
        await deps.db.coupons.updateOne({ _id: coupon.id }, { $inc: { usageCount: 1 } });
      }
    }

    const shipping = await quoteShipping(
      deps.db,
      input.shippingAddress.postalCode,
      subtotalCents,
    );
    const totalCents = subtotalCents - discountCents + shipping.priceCents;
    const id = newId();
    const number = orderNumber();
    const accessToken = randomToken();
    const timestamp = now();
    const pix = buildPixPayload({
      key: deps.config.pixKey,
      merchantName: deps.config.pixMerchantName,
      merchantCity: deps.config.pixMerchantCity,
      amountCents: totalCents,
      txid: number.replace(/[^A-Za-z0-9]/g, "").slice(0, 25),
    });

    const items: OrderItem[] = lines.map((line) => ({
      id: newId(),
      variantId: line.variant.id,
      sku: line.variant.sku,
      name: `${line.product.name} — ${line.variant.name}`,
      quantity: line.quantity,
      unitPriceCents: line.variant.priceCents,
      totalCents: line.totalCents,
    }));

    const order: Order = {
      id,
      number,
      accessTokenHash: await sha256(accessToken),
      customerEmail: input.email.toLowerCase(),
      customerName: input.name,
      customerPhone: input.phone,
      status: "PENDING_PAYMENT",
      currency: "BRL",
      subtotalCents,
      discountCents,
      shippingCents: shipping.priceCents,
      totalCents,
      shippingAddress: input.shippingAddress as unknown as Record<string, unknown>,
      items,
      payment: {
        method: "PIX",
        status: "PENDING",
        amountCents: totalCents,
        idempotencyKey,
        accessTokenCiphertext: await encryptSecret(accessToken, deps.config.sessionSecret),
        pix,
      },
      shipment: {
        status: "PENDING",
        service: shipping.zone,
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const changed = await decrementStock(
      deps.db,
      lines.map((line) => ({
        productId: line.productId,
        variantId: line.variant.id,
        quantity: line.quantity,
      })),
    );
    try {
      await deps.db.orders.insertOne({ _id: id, ...order });
    } catch (error) {
      for (const variantId of changed) {
        const line = lines.find((entry) => entry.variant.id === variantId);
        if (line) {
          await deps.db.storeProducts.updateOne(
            { _id: line.productId, "variants.id": variantId },
            { $inc: { "variants.$.stock": line.quantity } },
          );
        }
      }
      if (error instanceof Error && error.message.includes("E11000")) {
        throw conflict("Este checkout já foi processado. Recarregue a página.");
      }
      throw error;
    }

    return new Response(
      JSON.stringify({ order: serializeOrder(order), accessToken, pix }),
      { status: 201, headers: { "content-type": "application/json" } },
    );
  });

  app.get("/v1/orders/:id", async ({ request, params }) => {
    const accessToken = request.headers.get("x-order-access-token");
    if (!accessToken) throw badRequest("Token de acesso ao pedido obrigatório.");
    const order = await deps.db.orders.findOne({
      _id: params.id,
      accessTokenHash: await sha256(accessToken),
    });
    if (!order) throw notFound("Pedido não encontrado.");
    return serializeOrder(order);
  });

  app.get("/v1/admin/orders", async ({ request }) => {
    requireAdmin(request, deps.config);
    const data = await deps.db.orders.find().sort({ createdAt: -1 }).limit(200).toArray();
    return { data: data.map(serializeOrder) };
  });

  app.post("/v1/admin/orders/:id/paid", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const order = await deps.db.orders.findOne({ _id: params.id });
    if (!order) throw notFound("Pedido não encontrado.");
    if (order.status !== "PENDING_PAYMENT") throw conflict("Este pedido não está aguardando pagamento.");
    const updated = await deps.db.orders.findOneAndUpdate(
      { _id: order.id, status: "PENDING_PAYMENT" },
      {
        $set: {
          status: "PAID",
          "payment.status": "PAID",
          "payment.paidAt": now(),
          updatedAt: now(),
        },
      },
      { returnDocument: "after" },
    );
    if (!updated) throw conflict("Este pedido não está aguardando pagamento.");
    return { data: serializeOrder(updated) };
  });

  app.post("/v1/admin/orders/:id/cancel", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const order = await deps.db.orders.findOne({ _id: params.id });
    if (!order) throw notFound("Pedido não encontrado.");
    if (order.status === "CANCELED" || order.status === "REFUNDED") throw conflict("Pedido já encerrado.");
    await restoreStock(deps.db, order);
    const updated = await deps.db.orders.findOneAndUpdate(
      { _id: order.id },
      {
        $set: {
          status: "CANCELED",
          "payment.status": "CANCELED",
          updatedAt: now(),
        },
      },
      { returnDocument: "after" },
    );
    return { data: updated ? serializeOrder(updated) : null };
  });

  app.post("/v1/admin/orders/:id/ship", async ({ request, params }) => {
    requireAdmin(request, deps.config);
    const input = await readJson(
      request,
      z.object({
        trackingCode: z.string().trim().min(3).max(120),
        service: z.string().trim().min(2).max(120).optional(),
      }),
    );
    const updated = await deps.db.orders.findOneAndUpdate(
      { _id: params.id },
      {
        $set: {
          status: "SHIPPED",
          "shipment.status": "SHIPPED",
          "shipment.trackingCode": input.trackingCode,
          "shipment.service": input.service ?? "MANUAL",
          "shipment.shippedAt": now(),
          updatedAt: now(),
        },
      },
      { returnDocument: "after" },
    );
    if (!updated) throw notFound("Pedido não encontrado.");
    return { data: serializeOrder(updated) };
  });
}
