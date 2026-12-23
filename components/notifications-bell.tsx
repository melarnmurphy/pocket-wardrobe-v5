"use client";

import Link from "next/link";
import { Bell } from "lucide-react";
import { useState } from "react";
import { useNotifications } from "@/components/notifications-provider";

const SUBJECT_HREF: Record<string, (id: string) => string> = {
  thread: (id) => `/local/threads/${id}`,
  piece: (id) => `/wardrobe/${id}`,
  listing: (id) => `/local/${id}`,
  trend: (id) => `/trends/${id}`
};

/**
 * 9f notifications. The shell shows one bell per breakpoint, and both read the
 * same list from NotificationsProvider. "align" is the edge the panel hangs
 * from, because the sidebar is narrower than the panel.
 */
export function NotificationsBell({ align = "right" }: { align?: "left" | "right" }) {
  const [open, setOpen] = useState(false);
  const { items, unreadCount, markAllRead } = useNotifications();

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="notifications"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="relative flex h-8 w-8 items-center justify-center rounded-full hover:bg-[rgba(30,26,23,.06)]"
      >
        <Bell size={16} strokeWidth={1.5} />
        {unreadCount > 0 ? (
          <span className="absolute right-0 top-0 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--oxblood,var(--accent))] text-[9px] text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className={`absolute ${align === "left" ? "left-0" : "right-0"} top-[calc(100%+.5rem)] z-50 w-[300px] rounded-[14px] border border-[rgba(30,26,23,.11)] bg-[var(--cream,#fff)] p-2 shadow-lg`}>
          <div className="flex items-center justify-between px-2 py-1">
            <span className="text-[9px] font-semibold uppercase tracking-[.18em] text-[var(--stone)]">
              notifications
            </span>
            {unreadCount > 0 ? (
              <button
                type="button"
                className="text-[10px] underline text-[var(--stone)]"
                onClick={markAllRead}
              >
                mark all read
              </button>
            ) : null}
          </div>
          {items.length ? (
            <div className="mt-1 flex max-h-[320px] flex-col overflow-y-auto">
              {items.map((item) => {
                const href = item.subject_kind && item.subject_id ? SUBJECT_HREF[item.subject_kind]?.(item.subject_id) : null;
                const content = (
                  <div
                    className={[
                      "rounded-[8px] px-2 py-2 text-[12.5px]",
                      item.read_at ? "text-[var(--stone)]" : "text-[var(--ink)]"
                    ].join(" ")}
                  >
                    <p className="font-medium">{item.title}</p>
                    <p className="text-[11px] text-[var(--stone)]">{item.body}</p>
                  </div>
                );
                return href ? (
                  <Link key={item.id} href={href as never} onClick={() => setOpen(false)}>
                    {content}
                  </Link>
                ) : (
                  <div key={item.id}>{content}</div>
                );
              })}
            </div>
          ) : (
            <p className="px-2 py-4 text-center text-[11px] text-[var(--stone)]">
              nothing yet
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}
