import assert from "node:assert/strict";
import test from "node:test";
import { describeForecast, forecastSales } from "./salesForecast.ts";

const NOW = Date.parse("2026-12-29T15:00:00+05:00");
const sale = (daysAgo: number, quantity: number, status = "picked_up") => ({
  status,
  created_at: new Date(NOW - daysAgo * 86_400_000).toISOString(),
  items: [{ quantity }],
});

test("needs three full days since the first sale", () => {
  assert.deepEqual(forecastSales([], NOW), { ready: false, days: 0 });
  assert.deepEqual(forecastSales([sale(0, 5)], NOW), { ready: false, days: 0 });
  assert.deepEqual(forecastSales([sale(2, 5)], NOW), { ready: false, days: 2 });
  assert.equal(forecastSales([sale(3, 5)], NOW).ready, true);
  assert.equal(describeForecast({ ready: false, days: 2 }).value, "2 из 3 дней");
});

test("averages full days, ignores today and cancelled orders, counts empty days", () => {
  const orders = [sale(0, 100), sale(1, 4), sale(1, 50, "cancelled"), sale(2, 70, "not_picked_up"), sale(3, 5)];
  assert.deepEqual(forecastSales(orders, NOW), {
    ready: true, days: 3, perDay: 3, expected: 21, change: null,
  });
});

test("compares two full weeks and drops older sales", () => {
  const orders = [sale(40, 900)];
  for (let day = 1; day <= 14; day += 1) orders.push(sale(day, day <= 7 ? 3 : 2));
  const forecast = forecastSales(orders, NOW);
  assert.deepEqual(forecast, { ready: true, days: 14, perDay: 2.5, expected: 18, change: 50 });
  assert.deepEqual(describeForecast(forecast), {
    title: "Продажи растут: +50%", value: "≈ 18 шт.", hint: "В среднем 2,5 шт. в день за 14 дней.",
  });
});

test("titles follow the direction of the change", () => {
  const title = (change: number | null) =>
    describeForecast({ ready: true, days: 14, perDay: 1, expected: 7, change }).title;
  assert.equal(title(null), "Ожидаемые продажи");
  assert.equal(title(10), "Продажи стабильны");
  assert.equal(title(-10), "Продажи стабильны");
  assert.equal(title(-40), "Продажи снижаются: −40%");
});

test("days are split at midnight in Almaty", () => {
  const now = Date.parse("2026-12-29T00:30:00+05:00");
  const late = { status: "reserved", created_at: "2026-12-25T18:30:00Z", items: [{ quantity: 3 }] };
  const early = { ...late, created_at: "2026-12-25T19:30:00Z" };
  assert.equal(forecastSales([late], now).days, 4);
  assert.equal(forecastSales([early], now).days, 3);
});
