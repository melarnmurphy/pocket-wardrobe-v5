"use client";

import { useRef } from "react";

/**
 * The idempotency key for a form that can be sent more than once. Pressing send
 * again on the same contents reuses the key, so a lost reply never makes a
 * second message. Different contents are a new thing to send, with a new key.
 */
export function useSendKey() {
  const last = useRef<{ contents: string; key: string } | null>(null);

  return {
    keyFor(...contents: (string | number)[]): string {
      const written = JSON.stringify(contents);
      if (last.current?.contents !== written) last.current = { contents: written, key: crypto.randomUUID() };
      return last.current.key;
    },
    /** Call this once the contents have been sent or given up, so that the same words can be sent afresh. */
    forget() {
      last.current = null;
    }
  };
}
