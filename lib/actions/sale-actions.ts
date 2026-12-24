"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth-helpers";
import { saleSchema, type SaleInput } from "@/lib/validations/sale";
import {
  ORDER_STATUS,
  ORDER_CHANNEL,
  PAYMENT_METHOD,
  CASH_MOVEMENT_TYPE,
  NOTIFICATION_TYPE,
  SELF_SERVICE_DELIVERY_FEE,
  INVENTORY_MOVEMENT_TYPE,
} from "@/lib/constants";
import { deductStockForSale } from "@/lib/stock-deduction";
import { formatOrderNumber } from "@/lib/format";
import { resolveItemChoices } from "@/lib/item-choices";
import { dateKeyAR } from "@/lib/date-ar";
import { notifyOrderChanged } from "@/lib/production/service";

type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export async function createSale(
  input: SaleInput
): Promise<ActionResult<{ orderId: string; number: number; displayNumber: string; total: number }>> {
  const session = await requirePermission("sales.create");
  const parsed = saleSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };
  const data = parsed.data;

  const productIds = data.items.map((i) => i.productId);
  const products = await db.product.findMany({ where: { id: { in: productIds } } });
  const productMap = new Map(products.map((p) => [p.id, p]));

  for (const item of data.items) {
    if (!productMap.has(item.productId)) return { ok: false, error: "Hay un producto inválido en el carrito" };
  }

  const choices = await resolveItemChoices(data.items, products);
  if (!choices.ok) return choices;

  const subtotal = data.items.reduce((sum, item, i) => sum + choices.items[i].unitPrice * item.quantity, 0);
  const discount = Math.min(data.discount, subtotal);
  const deliveryFee = data.type === "DELIVERY" ? SELF_SERVICE_DELIVERY_FEE : 0;
  const cashTotal = Math.max(subtotal - discount, 0);
  const total = cashTotal + deliveryFee;

  const dayKey = dateKeyAR(new Date());

  const result = await db.$transaction(async (tx) => {
    const [max, maxChannel] = await Promise.all([
      tx.order.aggregate({ _max: { number: true } }),
      tx.order.aggregate({ where: { channel: ORDER_CHANNEL.COUNTER, dayKey }, _max: { channelNumber: true } }),
    ]);
    const number = (max._max.number ?? 1040) + 1;
    const channelNumber = (maxChannel._max.channelNumber ?? 0) + 1;

    const order = await tx.order.create({
      data: {
        number,
        channelNumber,
        dayKey,
        type: data.type,
        status: ORDER_STATUS.PREPARING,
        channel: ORDER_CHANNEL.COUNTER,
        customerId: data.customerId || null,
        servedById: session.user.id,
        tableNumber: data.type === "DINE_IN" ? data.tableNumber || null : null,
        deliveryAddress: data.type === "DELIVERY" ? data.deliveryAddress || null : null,
        subtotal,
        discount,
        total,
        // Va en las notas y no como cliente, para no llenar Clientes de nombres sueltos sin
        // teléfono. Pedidos, Cocina y el ticket ya muestran las notas del pedido.
        notes: data.customerName ? `Nombre: ${data.customerName}` : null,
        items: {
          create: data.items.map((item, i) => {
            const product = productMap.get(item.productId)!;
            const { unitPrice, notes } = choices.items[i];
            return {
              productId: item.productId,
              quantity: item.quantity,
              unitPrice,
              subtotal: unitPrice * item.quantity,
              notes,
              format: product.allowsFlavors ? product.name : null,
              flavors: item.flavorIds.length
                ? { create: item.flavorIds.map((flavorId) => ({ flavorId })) }
                : undefined,
            };
          }),
        },
      },
    });

    await tx.payment.create({
      data: { orderId: order.id, method: data.paymentMethod, amount: total },
    });

    await deductStockForSale(
      tx,
      data.items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
      formatOrderNumber(order.channel, order.channelNumber),
      order.id,
      session.user.id
    );

    const openRegister = await tx.cashRegister.findFirst({ where: { status: "OPEN" } });
    if (openRegister) {
      // El envío no entra a la caja del local (queda con el repartidor) — el efectivo
      // esperado de Caja solo debe reflejar el valor de los productos, no el total del
      // pedido (que sí incluye el envío, para el ticket y lo que paga el cliente).
      await tx.cashMovement.create({
        data: {
          cashRegisterId: openRegister.id,
          type: data.paymentMethod === PAYMENT_METHOD.CASH ? CASH_MOVEMENT_TYPE.SALE_CASH : CASH_MOVEMENT_TYPE.SALE_DIGITAL,
          amount: cashTotal,
          paymentMethod: data.paymentMethod,
          description: `Venta pedido #${formatOrderNumber(order.channel, order.channelNumber)}`,
          userId: session.user.id,
          orderId: order.id,
        },
      });
    }

    if (data.customerId) {
      await tx.customer.update({
        where: { id: data.customerId },
        data: {
          totalSpent: { increment: total },
          lastPurchaseAt: new Date(),
          points: { increment: Math.floor(total / 100) },
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: session.user.id,
        action: "order.create",
        entity: "Order",
        entityId: order.id,
        metadata: JSON.stringify({ number: order.number, total }),
      },
    });

    await tx.notification.create({
      data: {
        type: NOTIFICATION_TYPE.NEW_ORDER,
        title: "Nueva venta",
        message: `Pedido #${formatOrderNumber(order.channel, order.channelNumber)} por $${total.toLocaleString("es-AR")}`,
        link: "/admin/ventas",
      },
    });

    return order;
  }, { timeout: 15000 });

  after(() => notifyOrderChanged(result.id));
  revalidatePath("/admin/ventas");
  revalidatePath("/admin");
  return {
    ok: true,
    data: {
      orderId: result.id,
      number: result.number,
      displayNumber: formatOrderNumber(result.channel, result.channelNumber),
      total,
    },
  };
}

export async function cancelSale(orderId: string): Promise<ActionResult> {
  const session = await requirePermission("sales.create");

  const order = await db.order.findUnique({ where: { id: orderId } });
  if (!order) return { ok: false, error: "Venta no encontrada" };
  if (order.status === ORDER_STATUS.CANCELLED) return { ok: true, data: undefined };

  await db.$transaction(async (tx) => {
    await tx.order.update({ where: { id: orderId }, data: { status: ORDER_STATUS.CANCELLED } });
    await tx.cashMovement.deleteMany({ where: { orderId } });

    // Si el pedido ya había descontado stock (venta de Mostrador, o Autoservicio ya pasado
    // a "En preparación"), devolverlo — si no, no hay nada que devolver (todavía no se
    // había descontado, por ejemplo si estaba en "Por autorizar").
    const saleMovements = await tx.inventoryMovement.findMany({
      where: { orderId, type: INVENTORY_MOVEMENT_TYPE.SALE },
    });
    for (const m of saleMovements) {
      await tx.inventoryItem.update({
        where: { id: m.inventoryItemId },
        data: { currentStock: { increment: m.quantity } },
      });
      await tx.inventoryMovement.create({
        data: {
          inventoryItemId: m.inventoryItemId,
          type: INVENTORY_MOVEMENT_TYPE.ADJUSTMENT,
          quantity: m.quantity,
          reason: `Devolución por cancelación de pedido #${formatOrderNumber(order.channel, order.channelNumber)}`,
          userId: session.user.id,
          orderId,
        },
      });
    }
  });

  await db.auditLog.create({
    data: {
      userId: session.user.id,
      action: "order.cancel",
      entity: "Order",
      entityId: orderId,
      metadata: JSON.stringify({ number: order.number }),
    },
  });

  after(() => notifyOrderChanged(orderId));
  revalidatePath("/admin/ventas");
  revalidatePath("/admin/pedidos");
  revalidatePath("/admin");
  return { ok: true, data: undefined };
}
