/**
 * US8: a reserved order can be cancelled until pickup starts, and for ten
 * minutes after checkout even if it already has. The server works out the
 * exact moment and checks it again; pickup_start is only a fallback.
 */
export function canCancelOrder(
  order: { status: string; pickup_start: string | null; cancellable_until?: string | null },
  now: number,
): boolean {
  const until = order.cancellable_until ?? order.pickup_start;

  return order.status === "reserved" && until !== null && now < Date.parse(until);
}

/** "Можно отменить до 14:35" — только пока действует время передумать. */
export function graceHint(
  order: { status: string; pickup_start: string | null; cancellable_until?: string | null },
  now: number,
): string | null {
  if (!order.cancellable_until || !order.pickup_start ||
      now < Date.parse(order.pickup_start) || !canCancelOrder(order, now)) {
    return null;
  }

  const time = new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Almaty", hour: "2-digit", minute: "2-digit",
  }).format(new Date(order.cancellable_until));

  return `Заказ сделан по ошибке? Его можно отменить до ${time}.`;
}
