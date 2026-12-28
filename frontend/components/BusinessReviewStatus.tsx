"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

import type { Business } from "@/components/BusinessProvider";
import { describeApiError, isNetworkError, NETWORK_ERROR_MESSAGE } from "@/lib/apiErrors";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8001";

const fieldClass =
  "mt-2 w-full rounded-chip border border-[#DFC2AA] bg-white px-4 py-3 text-body outline-none focus:border-primary";

type StepState = "done" | "current" | "next";

function Step({ number, state, title, text }: {
  number: number;
  state: StepState;
  title: string;
  text: string;
}) {
  return (
    <li className="flex gap-4" aria-current={state === "current" ? "step" : undefined}>
      <span
        aria-hidden="true"
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-body font-bold ${
          state === "done"
            ? "bg-success-tint text-success-ink"
            : state === "current"
              ? "bg-primary text-white"
              : "bg-sand-deep text-muted"
        }`}
      >
        {state === "done" ? "✓" : number}
      </span>

      <div className="min-w-0">
        <h2 className={`text-body font-bold ${state === "next" ? "text-muted" : ""}`}>{title}</h2>
        <p className="mt-1 text-body leading-6 text-muted">{text}</p>
      </div>
    </li>
  );
}

/** Исправить отклонённую заявку и отправить её снова. */
function ResubmitForm({ business, onDone }: { business: Business; onDone: () => Promise<void> }) {
  const [name, setName] = useState(business.name);
  const [description, setDescription] = useState(business.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/business-auth/businesses/${business.id}/resubmit`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("access_token")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ name, description: description.trim() || null }),
      });

      // 409: заявку уже отправили в другой вкладке — просто обновим статус.
      if (!response.ok && response.status !== 409) {
        const data = await response.json().catch(() => null);
        throw new Error(describeApiError(data?.detail, "Не удалось отправить заявку."));
      }

      await onDone();
    } catch (err) {
      setError(
        isNetworkError(err)
          ? NETWORK_ERROR_MESSAGE
          : err instanceof Error ? err.message : "Не удалось отправить заявку.",
      );
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <label className="block text-body font-semibold">
        Название заведения
        <input
          required
          minLength={2}
          maxLength={150}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className={fieldClass}
        />
      </label>

      <label className="block text-body font-semibold">
        Описание
        <textarea
          rows={4}
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          className={fieldClass}
        />
      </label>

      {error ? <p role="alert" className="text-body text-danger-ink">{error}</p> : null}

      <button
        type="submit"
        disabled={saving}
        className="min-h-12 w-full rounded-chip bg-primary px-6 text-body font-bold text-white shadow-primary transition hover:bg-primary-strong disabled:opacity-60"
      >
        {saving ? "Отправляем…" : "Отправить снова"}
      </button>
    </form>
  );
}

/** Экран вместо кабинета, пока заведение не одобрено. */
export default function BusinessReviewStatus({ business, isOwner, onRefresh, onLogout }: {
  business: Business;
  isOwner: boolean;
  onRefresh: () => Promise<void>;
  onLogout: () => void;
}) {
  const rejected = business.status === "rejected";

  return (
    <main className="min-h-screen bg-sand px-5 py-8 text-ink sm:py-14">
      <div className="mx-auto max-w-xl">
        <Link href="/" className="text-2xl font-black tracking-[-0.05em] text-primary">
          SAVEAT
        </Link>

        <section className="mt-6 rounded-card-lg bg-surface p-6 shadow-soft sm:p-8">
          <p className="break-words text-caption font-semibold text-primary-strong">{business.name}</p>

          {rejected ? (
            <>
              <h1 className="mt-1 text-2xl font-bold">Заявка отклонена</h1>

              <div className="mt-5 rounded-chip bg-danger-tint p-4 text-danger-ink">
                <p className="text-caption font-semibold">Причина</p>
                <p className="mt-1 whitespace-pre-line break-words text-body">
                  {business.rejection_reason ?? "Причина не указана."}
                </p>
              </div>

              {isOwner ? (
                <>
                  <p className="mt-5 text-body leading-6 text-muted">
                    Исправьте данные и отправьте заявку ещё раз. Регистрироваться заново не нужно.
                  </p>
                  <ResubmitForm business={business} onDone={onRefresh} />
                </>
              ) : (
                <p className="mt-5 text-body text-muted">Отправить заявку снова может владелец.</p>
              )}
            </>
          ) : (
            <>
              <h1 className="mt-1 text-2xl font-bold">Заявка на проверке</h1>
              <p className="mt-2 text-body leading-6 text-muted">
                Сейчас от вас ничего не требуется.
              </p>

              <ol className="mt-6 space-y-5">
                <Step number={1} state="done" title="Заявка отправлена" text="Мы получили данные заведения." />
                <Step
                  number={2}
                  state="current"
                  title="Команда SAVEAT проверяет заведение"
                  text="Обычно это занимает 1–2 рабочих дня. О решении придёт уведомление на сайте."
                />
                <Step
                  number={3}
                  state="next"
                  title="Откроется кабинет"
                  text="Вы добавите филиал, товары и первое предложение."
                />
              </ol>

              <button
                type="button"
                onClick={() => void onRefresh()}
                className="mt-7 min-h-12 w-full rounded-chip bg-primary px-6 text-body font-bold text-white shadow-primary transition hover:bg-primary-strong"
              >
                Проверить статус
              </button>
            </>
          )}
        </section>

        <div className="mt-5 flex justify-center gap-6 text-body font-semibold text-primary-strong">
          <Link href="/" className="inline-flex min-h-11 items-center">На главную</Link>
          <button type="button" onClick={onLogout} className="min-h-11">Выйти</button>
        </div>
      </div>
    </main>
  );
}
