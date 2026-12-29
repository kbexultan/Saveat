"use client";

import { useState, type FormEvent } from "react";

import { describeApiError, isNetworkError, NETWORK_ERROR_MESSAGE } from "@/lib/apiErrors";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8001";
const MIN_REASON = 5;
const REASONS = ["Товар закончился", "Товар испортился", "Закрываемся раньше"];

/** Кнопка «Отменить заказ» с причиной, которую увидит покупатель. */
export default function BusinessOrderCancel<T>({ businessId, orderId, onCancelled }: {
  businessId: string;
  orderId: string;
  onCancelled: (order: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [restock, setRestock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");

    try {
      const response = await fetch(
        `${API_URL}/business-orders/${businessId}/${orderId}/cancel`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("access_token")}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ reason: reason.trim(), restock }),
        },
      );
      const data = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(
          response.status === 409
            ? "Этот заказ уже выдан или отменён. Обновите страницу."
            : response.status === 401
              ? "Сессия истекла. Войдите снова."
              : response.status === 403
                ? "Нет доступа к этому заказу."
                : describeApiError(data?.detail, "Не удалось отменить заказ."),
        );
      }

      onCancelled(data as T);
    } catch (err) {
      setError(
        isNetworkError(err)
          ? NETWORK_ERROR_MESSAGE
          : err instanceof Error ? err.message : "Не удалось отменить заказ.",
      );
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-5 min-h-11 rounded-xl border border-[#D87979] px-5 text-sm font-semibold text-primary-strong transition hover:bg-[#F7E7E1]"
      >
        Отменить заказ
      </button>
    );
  }

  return (
    <form onSubmit={submit} className="mt-5 rounded-2xl bg-[#FAF1E8] p-4">
      <label className="block text-sm font-semibold">
        Причина отмены — её увидит покупатель
        <textarea
          autoFocus
          required
          rows={2}
          maxLength={300}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          className="mt-2 w-full rounded-xl border border-[#DFC2AA] bg-white px-4 py-3 font-normal outline-none focus:border-primary"
        />
      </label>

      <div className="mt-2 flex flex-wrap gap-2">
        {REASONS.map((item) => (
          <button
            key={item}
            type="button"
            onClick={() => setReason(item)}
            className="min-h-9 rounded-full bg-white px-3 text-xs font-semibold text-[#806E68]"
          >
            {item}
          </button>
        ))}
      </div>

      <label className="mt-4 flex min-h-11 items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={restock}
          onChange={(event) => setRestock(event.target.checked)}
          className="h-5 w-5 shrink-0 accent-primary"
        />
        Товар в порядке, вернуть его в продажу
      </label>

      {error ? <p role="alert" className="mt-2 text-sm font-medium text-[#A64F55]">{error}</p> : null}

      <div className="mt-3 flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={busy || reason.trim().length < MIN_REASON}
          className="min-h-11 rounded-xl bg-danger-ink px-5 text-sm font-bold text-white disabled:opacity-50"
        >
          {busy ? "Отменяем…" : "Подтвердить отмену"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setOpen(false)}
          className="min-h-11 rounded-xl border border-[#D9C5B7] px-5 text-sm font-semibold"
        >
          Не отменять
        </button>
      </div>
    </form>
  );
}
