"use client";

import { useEffect, useId, useRef, useState } from "react";
import { DestructiveActionButton } from "@/components/destructive-action-button";
import {
  Field,
  FieldError,
  HairlineListRow,
  PillButton,
  Select,
  SidePanel,
  Tag,
  TextLink
} from "@/components/garderobe";
import { LookbookEntryFields } from "@/components/lookbook-entry-form";
import { LookbookPicture } from "@/components/lookbook-entry-card";
import {
  desiredItemText,
  garmentLabel,
  linkedItemLabel,
  sourceLabel,
  type LookbookLinkedItem
} from "@/components/lookbook-labels";
import type { LookbookListItem, WardrobeLookupItem } from "@/lib/domain/lookbook/service";
import { useToastedAction, type FormAction } from "@/lib/ui/use-toasted-action";

export type LookbookEntryActions = {
  updateEntryAction: FormAction;
  deleteEntryAction: FormAction;
  createItemAction: FormAction;
  updateItemAction: FormAction;
  deleteItemAction: FormAction;
};

type View = { name: "detail" } | { name: "edit" } | { name: "link" } | { name: "missing"; item?: LookbookLinkedItem };

const TITLES: Record<Exclude<View["name"], "detail">, string> = {
  edit: "edit this reference",
  link: "link a piece you own",
  missing: "note a missing piece"
};

/** One reference in full: its photo, its notes, and the pieces that would recreate it. */
export function LookbookEntryPanel({
  entry,
  garments,
  onClose,
  ...actions
}: LookbookEntryActions & {
  entry: LookbookListItem;
  garments: WardrobeLookupItem[];
  onClose: () => void;
}) {
  const formId = useId();
  const [view, setView] = useState<View>({ name: "detail" });
  const goBack = () => setView({ name: "detail" });
  const contentRef = useRef<HTMLDivElement>(null);
  const shownView = useRef<View>(view);

  // Changing the view removes the button that was pressed, so the focus moves to the new content.
  useEffect(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    if (!contentRef.current?.contains(document.activeElement)) contentRef.current?.focus();
  }, [view]);
  const title =
    view.name === "detail"
      ? entry.title || "untitled reference"
      : view.name === "missing" && view.item
        ? "edit this linked piece"
        : TITLES[view.name];

  const [editState, editAction, isSaving] = useToastedAction(actions.updateEntryAction, "Reference updated.", goBack);
  const [deleteState, deleteAction] = useToastedAction(actions.deleteEntryAction, "Reference deleted.", onClose);

  return (
    <SidePanel
      open
      onClose={onClose}
      title={title}
      footer={
        view.name === "detail" ? (
          <>
            <PillButton type="button" size="compact" variant="secondary" onClick={() => setView({ name: "edit" })}>
              edit
            </PillButton>
            <form action={deleteAction} className="shrink-0">
              <input type="hidden" name="id" value={entry.id} />
              <DestructiveActionButton idleLabel="delete" pendingLabel="deleting" />
            </form>
          </>
        ) : view.name === "edit" ? (
          <>
            <PillButton type="button" size="compact" variant="secondary" onClick={goBack}>
              cancel
            </PillButton>
            <PillButton type="submit" form={formId} size="compact" pending={isSaving} pendingLabel="saving">
              save it
            </PillButton>
          </>
        ) : (
          <PillButton type="button" size="compact" variant="secondary" onClick={goBack}>
            back to the reference
          </PillButton>
        )
      }
    >
      <div ref={contentRef} tabIndex={-1} className="outline-none">
        {view.name === "detail" ? (
          <>
            <EntryDetail entry={entry} />
            <LinkedPieces
              items={entry.items}
              garments={garments}
              deleteItemAction={actions.deleteItemAction}
              onEdit={(item) => setView({ name: "missing", item })}
              onLink={() => setView({ name: "link" })}
              onNote={() => setView({ name: "missing" })}
            />
            <ActionError state={deleteState} />
          </>
        ) : null}

        {view.name === "edit" ? (
          <form id={formId} action={editAction} className="flex flex-col gap-s20">
            <input type="hidden" name="id" value={entry.id} />
            <input type="hidden" name="image_path" value={entry.image_path || ""} />
            <LookbookEntryFields entry={entry} />
            <ActionError state={editState} />
          </form>
        ) : null}

        {view.name === "link" ? (
          <LinkOwnedPiece entryId={entry.id} garments={garments} action={actions.createItemAction} onDone={goBack} />
        ) : null}

        {view.name === "missing" ? (
          <LinkedPieceForm
            entryId={entry.id}
            item={view.item}
            garments={garments}
            action={view.item ? actions.updateItemAction : actions.createItemAction}
            onDone={goBack}
          />
        ) : null}
      </div>
    </SidePanel>
  );
}

function ActionError({ state }: { state: { status: string; message: string | null } }) {
  return state.status === "error" && state.message ? <FieldError>{state.message}</FieldError> : null;
}

function EntryDetail({ entry }: { entry: LookbookListItem }) {
  const tags = [...entry.aesthetic_tags, ...entry.occasion_tags];

  return (
    <>
      <LookbookPicture entry={entry} sizes="400px" />
      {entry.description ? <p className="pt-s14 text-body text-slate">{entry.description}</p> : null}
      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-s4 pt-s14">
          {[...new Set(tags)].map((tag) => (
            <Tag key={tag}>{tag}</Tag>
          ))}
        </div>
      ) : null}
      <p className="pt-s14 text-meta text-ink-meta">
        From {sourceLabel(entry.source_type)}
        {entry.source_url ? (
          <>
            {", "}
            <a
              href={entry.source_url}
              target="_blank"
              rel="noreferrer"
              className="inline-block py-s4 text-oxblood underline underline-offset-4 hover:text-oxblood-dark"
            >
              {hostName(entry.source_url)}
            </a>
          </>
        ) : null}
      </p>
    </>
  );
}

function LinkedPieces({
  items,
  garments,
  deleteItemAction,
  onEdit,
  onLink,
  onNote
}: {
  items: LookbookLinkedItem[];
  garments: WardrobeLookupItem[];
  deleteItemAction: FormAction;
  onEdit: (item: LookbookLinkedItem) => void;
  onLink: () => void;
  onNote: () => void;
}) {
  const [state, action] = useToastedAction(deleteItemAction, "Piece unlinked.");

  return (
    <section className="mt-s32 border-t border-line-section pt-s20">
      <h3 className="text-item text-ink">pieces in this look</h3>
      {items.length === 0 ? (
        <p className="pt-s8 text-body text-slate">
          Link what you own, and note what you are missing, to see how close you are.
        </p>
      ) : (
        items.map((item, index) => {
          const name = linkedItemLabel(item, garments);
          return (
            <HairlineListRow
              key={item.id}
              last={index === items.length - 1}
              title={name}
              meta={[item.garment_id ? "you own it" : "missing", item.role].filter(Boolean).join(" · ")}
            >
              <TextLink type="button" aria-label={`edit ${name}`} onClick={() => onEdit(item)}>
                edit
              </TextLink>
              <form action={action}>
                <input type="hidden" name="id" value={item.id} />
                <DestructiveActionButton idleLabel="unlink" pendingLabel="unlinking" confirmLabel="confirm" />
              </form>
            </HairlineListRow>
          );
        })
      )}
      <ActionError state={state} />
      <div className="flex flex-wrap gap-s8 pt-s14">
        <PillButton type="button" size="compact" fullWidth={false} onClick={onLink}>
          link a piece you own
        </PillButton>
        <PillButton type="button" size="compact" variant="secondary" fullWidth={false} onClick={onNote}>
          note a missing one
        </PillButton>
      </div>
    </section>
  );
}

function LinkOwnedPiece({
  entryId,
  garments,
  action,
  onDone
}: {
  entryId: string;
  garments: WardrobeLookupItem[];
  action: FormAction;
  onDone: () => void;
}) {
  const [query, setQuery] = useState("");
  const [state, formAction, isPending] = useToastedAction(action, "Piece linked.", onDone);
  const needle = query.trim().toLowerCase();
  const matches = garments.filter((garment) =>
    [garment.title, garment.category, garment.brand].filter(Boolean).join(" ").toLowerCase().includes(needle)
  );

  return (
    <>
      <Field
        label="find it in your wardrobe"
        type="search"
        hint="Search by name, category or brand."
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoFocus
      />
      <ActionError state={state} />
      <form action={formAction} className="pt-s14">
        <input type="hidden" name="lookbook_entry_id" value={entryId} />
        <input type="hidden" name="role" value="" />
        {matches.map((garment, index) => (
          <button
            key={garment.id}
            type="submit"
            name="garment_id"
            value={garment.id}
            aria-disabled={isPending || undefined}
            onClick={(event) => {
              if (isPending) event.preventDefault();
            }}
            className="group/row w-full text-left aria-disabled:opacity-45"
          >
            <HairlineListRow
              last={index === matches.length - 1}
              title={garment.title || garment.category}
              meta={[garment.brand, garment.category].filter(Boolean).join(" · ")}
              trailing={<span className="text-body text-oxblood">link it</span>}
            />
          </button>
        ))}
        {matches.length === 0 ? (
          <p className="text-body text-slate">
            {garments.length ? "Nothing in your wardrobe matches that." : "Your wardrobe is empty for now."}
          </p>
        ) : null}
      </form>
    </>
  );
}

function LinkedPieceForm({
  entryId,
  item,
  garments,
  action,
  onDone
}: {
  entryId: string;
  item?: LookbookLinkedItem;
  garments: WardrobeLookupItem[];
  action: FormAction;
  onDone: () => void;
}) {
  const [state, formAction, isPending] = useToastedAction(
    action,
    item ? "Linked piece updated." : "Missing piece noted.",
    onDone
  );

  return (
    <form action={formAction} className="flex flex-col gap-s20">
      <input type="hidden" name="lookbook_entry_id" value={entryId} />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      {item ? (
        <Select
          label="piece you own"
          name="garment_id"
          defaultValue={item.garment_id ?? ""}
          options={[
            { value: "", label: "none, it is still missing" },
            ...garments.map((garment) => ({ value: garment.id, label: garmentLabel(garment) }))
          ]}
        />
      ) : (
        <input type="hidden" name="garment_id" value="" />
      )}
      <Field
        label="missing piece"
        name="desired_title"
        optional={Boolean(item)}
        required={!item}
        defaultValue={item ? desiredItemText(item, "title") : ""}
        placeholder="soft ivory trench"
      />
      <Field
        label="category"
        name="desired_category"
        optional
        defaultValue={item ? desiredItemText(item, "category") : ""}
        placeholder="coat"
      />
      <Field
        label="notes"
        name="desired_notes"
        optional
        defaultValue={item ? desiredItemText(item, "notes") : ""}
        placeholder="lightweight, relaxed shape"
      />
      <Field
        label="part of the outfit"
        name="role"
        optional
        defaultValue={item?.role ?? ""}
        placeholder="outerwear, shoes or bag"
      />
      <ActionError state={state} />
      <PillButton type="submit" size="compact" pending={isPending} pendingLabel="saving">
        {item ? "save it" : "note it"}
      </PillButton>
    </form>
  );
}

function hostName(sourceUrl: string) {
  try {
    return new URL(sourceUrl).hostname.replace(/^www\./, "");
  } catch {
    return "the original";
  }
}
