"use client";

import { createContext, use, useCallback, useEffect, useMemo, useState } from "react";
import {
  listNotificationsAction,
  markAllNotificationsReadAction
} from "@/app/notifications-actions";
import type { AppNotification } from "@/lib/domain/notifications";

const REFRESH_INTERVAL_MS = 60_000;

type NotificationsValue = {
  items: AppNotification[];
  unreadCount: number;
  markAllRead: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationsValue | null>(null);

/** The one place that fetches notifications, however many bells are on screen. */
export function NotificationsProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<AppNotification[]>([]);

  useEffect(() => {
    let active = true;

    async function refresh() {
      // A tab nobody is looking at has no bell to keep up to date.
      if (document.visibilityState === "hidden") return;
      const latest = await listNotificationsAction().catch(() => null);
      if (active && latest) setItems(latest);
    }

    void refresh();
    const interval = window.setInterval(refresh, REFRESH_INTERVAL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const markAllRead = useCallback(async () => {
    await markAllNotificationsReadAction();
    const readAt = new Date().toISOString();
    setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? readAt })));
  }, []);

  const value = useMemo(
    () => ({ items, unreadCount: items.filter((item) => !item.read_at).length, markAllRead }),
    [items, markAllRead]
  );

  return <NotificationsContext value={value}>{children}</NotificationsContext>;
}

export function useNotifications(): NotificationsValue {
  const value = use(NotificationsContext);
  if (!value) throw new Error("useNotifications needs a NotificationsProvider above it.");
  return value;
}
