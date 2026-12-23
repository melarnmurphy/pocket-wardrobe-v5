"use client";

import type { FormEvent, KeyboardEvent, ReactNode } from "react";
import { PillButton, TextArea } from "@/components/garderobe";

type ComposerProps = {
  name: string;
  draft: string;
  onDraft: (draft: string) => void;
  onSend: (body: string) => void;
  /** True while a card above holds the main action, because a screen has one primary button. */
  quiet: boolean;
  /** Other things to do, above the message field. */
  children?: ReactNode;
};

export function Composer({ name, draft, onDraft, onSend, quiet, children }: ComposerProps) {
  const send = () => {
    const body = draft.trim();
    if (!body) return;
    onDraft("");
    onSend(body);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    send();
  };

  const press = (event: KeyboardEvent) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    // A phone's keyboard has no easy way to start a new line, so Enter does that there.
    if (window.matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    send();
  };

  return (
    <div className="flex flex-col gap-s14">
      {children}
      <form onSubmit={submit} className="flex items-end gap-s8">
        <TextArea
          label={`message ${name}`}
          className="min-w-0 flex-1"
          rows={1}
          maxLength={2000}
          value={draft}
          onChange={(event) => onDraft(event.target.value)}
          onKeyDown={press}
        />
        <PillButton type="submit" size="compact" variant={quiet ? "secondary" : "primary"} fullWidth={false}>
          send
        </PillButton>
      </form>
    </div>
  );
}
