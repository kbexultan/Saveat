import assert from "node:assert/strict";
import test from "node:test";
import { notificationLink } from "./notificationLink.ts";

test("notifications open the page they are about", () => {
  const link = (type: string, order_id: string | null = null) => notificationLink({ type, order_id });
  assert.equal(link("business_request"), "/admin/businesses");
  assert.equal(link("business_approved"), "/business/dashboard");
  assert.equal(link("business_rejected"), "/business/dashboard");
  assert.equal(link("order_created", "42"), "/orders/42");
  assert.equal(link("new_offer"), null);
});
