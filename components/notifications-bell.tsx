"use client";

import Link from "next/link";
import type { Route } from "next";
import { Bell } from "lucide-react";
import { useState } from "react";
import { HairlineListRow, SidePanel, TextLink } from "@/components/garderobe";
import { useNotifications } from "@/components/notifications-provider";

const SUBJECT_HREF: Record<string, (id: string) => string> = {
  thread: (id) => `/local/threads/${id}`,
  piece: (id) => `/wardrobe/${id}`,
  listing: (id) => `/local/${id}`,
  trend: (id) => `/trends/${id}`
};

/** 9f notifications. The shell shows one bell per breakpoint, and both read the same list. */
export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const { items, unreadCount, markAllRead } = useNotifications();
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        aria-label={unreadCount ? `notifications, ${unreadCount} unread` : "notifications"}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="relative flex size-8 items-center justify-center rounded-full text-ink hover:bg-fill max-md:size-11"
      >
        <Bell size={18} strokeWidth={1.5} aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-pill bg-oxblood px-1 text-[10.5px] leading-none text-cream max-md:right-1 max-md:top-1"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      <SidePanel open={open} onClose={close} title="notifications" description={items.length ? undefined : "Nothing yet."}>
        {unreadCount > 0 ? (
          <TextLink type="button" onClick={markAllRead}>
            mark all read
          </TextLink>
        ) : null}
        {items.map((item, index) => {
          const href = item.subject_kind && item.subject_id ? SUBJECT_HREF[item.subject_kind]?.(item.subject_id) : null;
          const row = (
            <HairlineListRow
              title={<span className={item.read_at ? "text-slate" : "font-medium"}>{item.title}</span>}
              meta={item.body}
              last={index === items.length - 1}
            />
          );
          return href ? (
            <Link key={item.id} href={href as Route} onClick={close} className="group/row block">
              {row}
            </Link>
          ) : (
            <div key={item.id}>{row}</div>
          );
        })}
      </SidePanel>
    </>
  );
}
