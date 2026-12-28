/** Куда ведёт уведомление. null — открывать нечего. */
export function notificationLink(item: {
  type: string;
  order_id: string | null;
}): string | null {
  switch (item.type) {
    case "business_request":
      return "/admin/businesses";

    case "business_approved":
    case "business_rejected":
      return "/business/dashboard";

    default:
      return item.order_id ? `/orders/${item.order_id}` : null;
  }
}
