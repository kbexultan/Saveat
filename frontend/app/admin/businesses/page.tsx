"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/components/AuthProvider";
import Header from "@/components/Header";
import { useToast } from "@/components/ToastProvider";
import { describeApiError, isNetworkError, NETWORK_ERROR_MESSAGE } from "@/lib/apiErrors";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8001";
const MIN_REASON = 5;

type BusinessRequest = {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  owner: { full_name: string; email: string | null; phone: string | null } | null;
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Almaty",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

async function adminFetch(path: string, body?: unknown) {
  const response = await fetch(`${API_URL}/admin/business-requests${path}`, {
    method: path ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${localStorage.getItem("access_token")}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const data = await response.json().catch(() => null);

    throw new Error(
      response.status === 409
        ? "Эту заявку уже рассмотрели."
        : response.status === 403
          ? "Нет доступа к заявкам."
          : describeApiError(data?.detail, "Не удалось выполнить действие."),
    );
  }

  return response.json();
}

function errorText(error: unknown) {
  return isNetworkError(error)
    ? NETWORK_ERROR_MESSAGE
    : error instanceof Error ? error.message : "Произошла ошибка.";
}

function RequestCard({ request, onReviewed }: {
  request: BusinessRequest;
  onReviewed: () => Promise<void>;
}) {
  const toast = useToast();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const { owner } = request;

  async function review(action: "approve" | "reject") {
    setBusy(true);

    try {
      await adminFetch(
        `/${request.id}/${action}`,
        action === "reject" ? { reason: reason.trim() } : undefined,
      );
      toast.success(
        action === "approve" ? "Заведение одобрено" : "Заявка отклонена",
        "Владелец получит уведомление.",
      );
    } catch (error) {
      toast.error("Не получилось", errorText(error));
    }

    // И после ошибки: заявку мог рассмотреть другой администратор.
    await onReviewed();
    setBusy(false);
  }

  return (
    <li className="rounded-card-lg bg-surface p-5 shadow-soft sm:p-6">
      <h2 className="break-words text-section font-bold">{request.name}</h2>
      <p className="mt-1 text-caption text-subtle">Отправлена {formatDate(request.created_at)}</p>
      <p className="mt-3 whitespace-pre-line break-words text-body leading-6 text-muted">
        {request.description || "Описание не заполнено."}
      </p>

      <dl className="mt-4 grid gap-3 rounded-chip bg-sand p-4 text-body sm:grid-cols-3">
        <div className="min-w-0">
          <dt className="text-caption text-subtle">Владелец</dt>
          <dd className="break-words font-semibold">{owner?.full_name ?? "Не найден"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-caption text-subtle">Телефон</dt>
          <dd className="font-semibold">
            {owner?.phone ? <a href={`tel:${owner.phone}`} className="underline">{owner.phone}</a> : "Не указан"}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-caption text-subtle">Email</dt>
          <dd className="break-all font-semibold">
            {owner?.email ? <a href={`mailto:${owner.email}`} className="underline">{owner.email}</a> : "Не указан"}
          </dd>
        </div>
      </dl>

      {rejecting ? (
        <form
          className="mt-4"
          onSubmit={(event) => {
            event.preventDefault();
            void review("reject");
          }}
        >
          <label className="block text-body font-semibold">
            Причина отказа — её увидит владелец
            <textarea
              autoFocus
              required
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Например: укажите адрес пекарни в описании"
              className="mt-2 w-full rounded-chip border border-[#DFC2AA] bg-white px-4 py-3 text-body font-normal outline-none focus:border-primary"
            />
          </label>

          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={busy || reason.trim().length < MIN_REASON}
              className="min-h-11 rounded-chip bg-danger-ink px-5 text-body font-bold text-white disabled:opacity-50"
            >
              {busy ? "Минуту…" : "Отклонить заявку"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setRejecting(false)}
              className="min-h-11 rounded-chip bg-sand-deep px-5 text-body font-semibold text-muted"
            >
              Отмена
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void review("approve")}
            className="min-h-11 rounded-chip bg-primary px-6 text-body font-bold text-white shadow-primary transition hover:bg-primary-strong disabled:opacity-60"
          >
            {busy ? "Минуту…" : "Одобрить"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setRejecting(true)}
            className="min-h-11 rounded-chip bg-sand-deep px-6 text-body font-semibold text-muted disabled:opacity-60"
          >
            Отклонить
          </button>
        </div>
      )}
    </li>
  );
}

export default function AdminBusinessesPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const [requests, setRequests] = useState<BusinessRequest[] | null>(null);
  const [error, setError] = useState("");
  const isAdmin = Boolean(user?.is_admin);

  const load = useCallback(async () => {
    try {
      setRequests(await adminFetch(""));
      setError("");
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!isAdmin) {
      return;
    }

    const timer = setTimeout(() => void load(), 0);

    return () => clearTimeout(timer);
  }, [isAdmin, load]);

  return (
    <main className="saveat-mobile-page min-h-screen bg-sand text-ink">
      <Header variant="home" />

      <section className="saveat-screen mx-auto max-w-3xl px-6 py-8 sm:py-12">
        <p className="text-caption font-semibold text-primary-strong">Администратор SAVEAT</p>
        <h1 className="mt-1 text-3xl font-bold tracking-[-0.04em] sm:text-4xl">Заявки заведений</h1>

        <div className="mt-6">
          {authLoading || !user ? (
            <p className="text-body text-muted">Загружаем…</p>
          ) : !isAdmin ? (
            <p className="rounded-card-lg bg-surface p-6 text-body shadow-soft">
              Эта страница доступна только администраторам SAVEAT.
            </p>
          ) : (
            <>
              {error ? (
                <div role="alert" className="mb-4 rounded-card-lg bg-danger-tint p-5 text-body text-danger-ink">
                  {error}{" "}
                  <button type="button" onClick={() => void load()} className="font-bold underline">
                    Повторить
                  </button>
                </div>
              ) : null}

              {requests === null ? (
                error ? null : <p className="text-body text-muted">Загружаем заявки…</p>
              ) : requests.length === 0 ? (
                <p className="rounded-card-lg bg-surface px-6 py-10 text-center text-body text-muted shadow-soft">
                  Новых заявок нет.
                </p>
              ) : (
                <ul className="space-y-4">
                  {requests.map((request) => (
                    <RequestCard key={request.id} request={request} onReviewed={load} />
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}
