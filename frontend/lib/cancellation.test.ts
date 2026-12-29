import assert from "node:assert/strict";
import test from "node:test";
import { canCancelOrder, graceHint } from "./cancellation.ts";

test("cancellation ends exactly at pickup start and respects order status", () => {
  const start = Date.parse("2026-11-07T12:00:00+05:00");
  const order = { status: "reserved", pickup_start: "2026-11-07T07:00:00Z" };
  assert.equal(canCancelOrder(order, start - 1), true);
  assert.equal(canCancelOrder(order, start), false);
  assert.equal(canCancelOrder(order, start + 1), false);
  for (const status of ["paid", "ready", "picked_up", "cancelled"]) {
    assert.equal(canCancelOrder({ ...order, status }, start - 1), false);
  }
  assert.equal(canCancelOrder({ ...order, pickup_start: null }, start - 1), false);
  assert.equal(canCancelOrder({ ...order, pickup_start: "bad-date" }, start - 1), false);
});

test("the server deadline wins over pickup start", () => {
  const order = {
    status: "reserved",
    pickup_start: "2026-11-07T04:00:00Z",
    cancellable_until: "2026-11-07T07:10:00Z",
  };
  const until = Date.parse(order.cancellable_until);
  assert.equal(canCancelOrder(order, until - 1), true);
  assert.equal(canCancelOrder(order, until), false);
  assert.equal(canCancelOrder({ ...order, status: "not_picked_up" }, until - 1), false);

  assert.equal(graceHint(order, until - 1), "Заказ сделан по ошибке? Его можно отменить до 12:10.");
  assert.equal(graceHint(order, until), null);
  // Before pickup starts the ordinary rule applies and needs no hint.
  assert.equal(graceHint(order, Date.parse(order.pickup_start) - 1), null);
});
