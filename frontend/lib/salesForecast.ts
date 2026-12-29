import { isLostOrder } from "./orders.ts";
import { pluralize } from "./plural.ts";

const DAY_MS = 86_400_000;

/** Меньше трёх полных дней — это случайность, а не прогноз. */
export const MIN_FORECAST_DAYS = 3;
const WINDOW_DAYS = 14;
/** Колебания в пределах 10% считаем обычным шумом. */
const STABLE_PERCENT = 10;

type ForecastOrder = {
  status: string;
  created_at: string;
  items?: { quantity: number }[];
};

export type SalesForecast =
  | { ready: false; days: number }
  | {
      ready: true;
      days: number;
      perDay: number;
      /** Ожидаемые продажи на следующие 7 дней, шт. */
      expected: number;
      /** Последние 7 полных дней к предыдущим 7, %. */
      change: number | null;
    };

/** Календарный день по времени Алматы в формате YYYY-MM-DD. */
export function almatyDayKey(value: Date | string | number) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Almaty",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function dayNumber(value: string | number) {
  return Date.parse(`${almatyDayKey(value)}T00:00:00Z`) / DAY_MS;
}

/**
 * Прогноз продаж в штуках: среднее за последние полные дни, до 14.
 * Сегодня не учитываем: день ещё идёт и занижал бы результат.
 * Дни без продаж после первой продажи входят в среднее как нули.
 */
export function forecastSales(
  orders: ForecastOrder[],
  now: number = Date.now(),
): SalesForecast {
  const today = dayNumber(now);
  const soldByAge = new Map<number, number>();
  let history = 0;

  for (const order of orders) {
    if (isLostOrder(order.status)) {
      continue;
    }

    // 1 — вчера, 2 — позавчера и так далее.
    const age = today - dayNumber(order.created_at);
    const units = (order.items ?? []).reduce((sum, item) => sum + item.quantity, 0);

    if (age < 1 || units === 0) {
      continue;
    }

    history = Math.max(history, age);
    soldByAge.set(age, (soldByAge.get(age) ?? 0) + units);
  }

  if (history < MIN_FORECAST_DAYS) {
    return { ready: false, days: history };
  }

  const sold = (from: number, to: number) => {
    let sum = 0;

    for (let age = from; age <= to; age += 1) {
      sum += soldByAge.get(age) ?? 0;
    }

    return sum;
  };

  const days = Math.min(history, WINDOW_DAYS);
  const perDay = sold(1, days) / days;
  const previousWeek = days === WINDOW_DAYS ? sold(8, 14) : 0;

  return {
    ready: true,
    days,
    perDay,
    expected: Math.round(perDay * 7),
    change:
      previousWeek > 0
        ? Math.round(((sold(1, 7) - previousWeek) / previousWeek) * 100)
        : null,
  };
}

/** Тексты карточки прогноза. */
export function describeForecast(forecast: SalesForecast) {
  if (!forecast.ready) {
    return {
      title: "Собираем данные",
      value: `${forecast.days} из ${MIN_FORECAST_DAYS} дней`,
      hint: `Прогноз появится через ${MIN_FORECAST_DAYS} полных дня после первой продажи.`,
    };
  }

  const { change, days, perDay, expected } = forecast;
  const average = perDay.toLocaleString("ru-RU", { maximumFractionDigits: 1 });

  return {
    title:
      change === null
        ? "Ожидаемые продажи"
        : change > STABLE_PERCENT
          ? `Продажи растут: +${change}%`
          : change < -STABLE_PERCENT
            ? `Продажи снижаются: −${Math.abs(change)}%`
            : "Продажи стабильны",
    value: `≈ ${expected} шт.`,
    hint: `В среднем ${average} шт. в день за ${days} ${pluralize(days, "день", "дня", "дней")}.`,
  };
}
