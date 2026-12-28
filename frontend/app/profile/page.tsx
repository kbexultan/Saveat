"use client";

import Header from "@/components/Header";
import { useAuth } from "@/components/AuthProvider";
import { useFavorites } from "@/components/FavoritesProvider";
import { useSubscriptions } from "@/components/SubscriptionsProvider";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import {
  formatBusinessCount,
  formatOfferCount,
} from "@/lib/plural";

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading, logout } = useAuth();

  /*
    Провайдер избранного живёт в layout и уже загрузил список,
    поэтому счётчик показываем без отдельного запроса.

    favoriteOffers — только доступные сейчас предложения: бэкенд
    отсекает снятые, распроданные и просроченные. Считаем именно их,
    иначе на странице избранного окажется меньше карточек, чем
    обещает счётчик.
  */
  const {
    favoriteOffers,
    loading: favoritesLoading,
  } = useFavorites();

  /*
    Подписки тоже уже загружены провайдером из layout.

    Избранное и подписки решают разные задачи: избранное живёт до
    момента, пока предложение не разберут, а подписка держится на
    заведении и приносит уведомление о каждой новой скидке.
  */
  const {
    businesses: subscribedBusinesses,
    loading: subscriptionsLoading,
  } = useSubscriptions();

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
  }, [loading, user, router]);

  function handleLogout() {
    logout();
    router.push("/");
  }

  /*
    Это будет видно в основном только если человек
    открыл /profile напрямую после перезагрузки браузера.

    При переходе с главной user уже находится
    в AuthProvider и профиль появится сразу.
  */
  if (loading) {
    return (
      <main className="saveat-mobile-page min-h-screen bg-sand text-ink">
        <Header variant="home" />

        <section className="saveat-screen mx-auto max-w-5xl px-6 py-12">
          <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
            <div className="h-[430px] animate-pulse rounded-[32px] border border-[#DFC2AA] bg-[#FFFAF5]" />

            <div className="space-y-6">
              <div className="h-56 animate-pulse saveat-surface rounded-[28px] border border-[#DFC2AA] bg-[#FFFAF5]" />

              <div className="h-56 animate-pulse saveat-surface rounded-[28px] border border-[#DFC2AA] bg-[#FFFAF5]" />

              <div className="h-48 animate-pulse saveat-surface rounded-[28px] border border-[#DFC2AA] bg-[#FFFAF5]" />
            </div>
          </div>
        </section>
      </main>
    );
  }

  if (!user) {
    return null;
  }

  const firstLetter =
    user.full_name?.trim().charAt(0).toUpperCase() || "?";

  return (
    <main className="saveat-mobile-page min-h-screen bg-sand text-ink">
      <Header variant="home" />

      <section className="saveat-screen mx-auto max-w-5xl px-6 py-12">
        <div className="grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
          {/* Profile */}
          <div className="rounded-[32px] border border-[#DFC2AA] bg-[#FFFAF5] p-8 shadow-[0_20px_60px_rgba(91,60,44,0.08)]">
            <div className="flex items-center gap-5 border-b border-[#EADFD6] pb-7">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-primary text-3xl font-bold text-white">
                {firstLetter}
              </div>

              <div>
                <p className="text-sm font-medium text-[#C5686D]">
                  Мой профиль
                </p>

                <h1 className="mt-1 text-3xl font-bold">
                  {user.full_name}
                </h1>

                <p className="mt-1 text-sm text-[#8B746C]">
                  Пользователь SAVEAT
                </p>
              </div>
            </div>

            <div className="mt-8">
              <h2 className="text-xl font-bold">
                Личная информация
              </h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl bg-[#FAEFE4] p-5">
                  <p className="text-xs font-medium uppercase tracking-wide text-[#A2877C]">
                    Имя
                  </p>

                  <p className="mt-2 font-semibold">
                    {user.full_name}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAEFE4] p-5">
                  <p className="text-xs font-medium uppercase tracking-wide text-[#A2877C]">
                    Email
                  </p>

                  <p className="mt-2 break-words font-semibold">
                    {user.email ?? "Не указан"}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAEFE4] p-5">
                  <p className="text-xs font-medium uppercase tracking-wide text-[#A2877C]">
                    Телефон
                  </p>

                  <p className="mt-2 font-semibold">
                    {user.phone ?? "Не указан"}
                  </p>
                </div>

                <div className="rounded-2xl bg-[#FAEFE4] p-5">
                  <p className="text-xs font-medium uppercase tracking-wide text-[#A2877C]">
                    Статус аккаунта
                  </p>

                  <div className="mt-2 flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#7BAA74]" />

                    <p className="font-semibold text-[#5E8259]">
                      Активен
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right */}
          <div className="space-y-6">
            {user.is_admin ? (
              <div className="saveat-surface rounded-[28px] border border-[#DFC2AA] bg-[#FFFAF5] p-6 shadow-[0_15px_45px_rgba(91,60,44,0.07)]">
                <p className="text-sm font-medium text-[#C5686D]">
                  Администратор SAVEAT
                </p>

                <h2 className="mt-1 text-xl font-bold">
                  Заявки заведений
                </h2>

                <Link
                  href="/admin/businesses"
                  className="mt-5 flex w-full items-center justify-center rounded-2xl bg-primary py-3 text-sm font-semibold text-white transition hover:bg-primary-strong"
                >
                  Открыть заявки
                </Link>
              </div>
            ) : null}

            <div className="saveat-surface rounded-[28px] border border-[#DFC2AA] bg-[#FFFAF5] p-6 shadow-[0_15px_45px_rgba(91,60,44,0.07)]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#C5686D]">
                    SAVEAT
                  </p>

                  <h2 className="mt-1 text-xl font-bold">
                    Мои заказы
                  </h2>
                </div>

                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F7DFDC] text-xl">
                  🛍️
                </div>
              </div>

              <p className="mt-4 text-sm leading-6 text-[#8B746C]">
                Активные и прошлые бронирования будут находиться
                на отдельной странице.
              </p>

              <button
                onClick={() =>
                  router.push("/orders")
                }
                className="mt-5 w-full rounded-2xl bg-primary py-3 text-sm font-semibold text-white transition hover:bg-primary-strong"
              >
                Посмотреть мои заказы
              </button>
            </div>

            <div className="saveat-surface rounded-[28px] border border-[#DFC2AA] bg-[#FFFAF5] p-6 shadow-[0_15px_45px_rgba(91,60,44,0.07)]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#C5686D]">
                    SAVEAT
                  </p>

                  <h2 className="mt-1 text-xl font-bold">
                    Избранное
                  </h2>
                </div>

                <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F7DFDC] text-xl">
                  ❤️

                  {!favoritesLoading && favoriteOffers.length > 0 ? (
                    <span className="absolute -right-1.5 -top-1.5 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
                      {favoriteOffers.length > 99
                        ? "99+"
                        : favoriteOffers.length}
                    </span>
                  ) : null}
                </div>
              </div>

              <p className="mt-4 text-sm leading-6 text-[#8B746C]">
                {favoritesLoading
                  ? "Загружаем сохранённые предложения…"
                  : favoriteOffers.length === 0
                    ? "Вы пока ничего не сохранили. Нажмите на сердце у предложения, и оно окажется здесь."
                    : `${formatOfferCount(favoriteOffers.length)} доступно прямо сейчас.`}
              </p>

              <button
                onClick={() =>
                  router.push("/favorites")
                }
                className="mt-5 w-full rounded-2xl bg-primary py-3 text-sm font-semibold text-white transition hover:bg-primary-strong"
              >
                Открыть избранное
              </button>
            </div>

            <div className="saveat-surface rounded-[28px] border border-[#DFC2AA] bg-[#FFFAF5] p-6 shadow-[0_15px_45px_rgba(91,60,44,0.07)]">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-[#C5686D]">
                    SAVEAT
                  </p>

                  <h2 className="mt-1 text-xl font-bold">
                    Подписки
                  </h2>
                </div>

                <div className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F7DFDC] text-xl">
                  ⭐

                  {!subscriptionsLoading &&
                  subscribedBusinesses.length > 0 ? (
                    <span className="absolute -right-1.5 -top-1.5 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
                      {subscribedBusinesses.length > 99
                        ? "99+"
                        : subscribedBusinesses.length}
                    </span>
                  ) : null}
                </div>
              </div>

              <p className="mt-4 text-sm leading-6 text-[#8B746C]">
                {subscriptionsLoading
                  ? "Загружаем подписки…"
                  : subscribedBusinesses.length === 0
                    ? "Вы пока ни на кого не подписаны. Найдите любимое место — сообщим о каждой новой скидке."
                    : `${formatBusinessCount(subscribedBusinesses.length)} в подписках.`}
              </p>

              {/*
                Пусто — ведём в поиск, иначе кнопка «Мои подписки»
                открывала бы заведомо пустую страницу.
              */}
              <Link
                href={
                  subscribedBusinesses.length === 0
                    ? "/businesses"
                    : "/subscriptions"
                }
                className="mt-5 flex w-full items-center justify-center rounded-2xl bg-primary py-3 text-sm font-semibold text-white transition hover:bg-primary-strong"
              >
                {subscribedBusinesses.length === 0
                  ? "Найти заведения"
                  : "Мои подписки"}
              </Link>
            </div>

            <div className="saveat-surface rounded-[28px] border border-[#DFC2AA] bg-[#FFFAF5] p-6 shadow-[0_15px_45px_rgba(91,60,44,0.07)]">
              <h2 className="text-lg font-bold">
                Аккаунт
              </h2>

              <p className="mt-2 text-sm leading-6 text-[#8B746C]">
                Выйти из текущего аккаунта на этом устройстве.
              </p>

              <button
                onClick={handleLogout}
                className="mt-5 w-full rounded-2xl border border-[#D8B7A9] bg-[#FFFDF9] py-3 text-sm font-semibold text-[#B55F64] transition hover:bg-[#F9E7E3]"
              >
                Выйти из аккаунта
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}