"use client";

import { useId, useState } from "react";
import { DestructiveActionButton } from "@/components/destructive-action-button";
import { EmptyState, Field, FieldError, PillButton, SidePanel, Tag, TextArea, TextLink } from "@/components/garderobe";
import { PageSection } from "@/components/garderobe/templates";
import { useStoredValueHint } from "@/components/style-rule-preview";
import type { StyleRuleListItem } from "@/lib/domain/style-rules/service";
import { useToastedAction, type FormAction } from "@/lib/ui/use-toasted-action";

const RULES_SHOWN = 12;

const words = (value: string) => value.replaceAll("_", " ");

function ruleSentence(rule: StyleRuleListItem) {
  return `${words(rule.subject_value)} ${words(rule.predicate)} ${words(rule.object_value)}`;
}

/** A titled list of rules. Only a person's own rules can be edited. */
export function StyleRuleSection({
  title,
  rules,
  editable,
  updateAction,
  deleteAction
}: {
  title: string;
  rules: StyleRuleListItem[];
  editable?: boolean;
  updateAction: FormAction;
  deleteAction: FormAction;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const editing = rules.find((rule) => rule.id === editingId);
  const shown = showAll ? rules : rules.slice(0, RULES_SHOWN);

  return (
    <PageSection title={title} action={<span className="text-meta text-ink-meta">{rules.length}</span>}>
      {rules.length ? (
        <ul className="grid gap-x-s46 lg:grid-cols-2">
          {shown.map((rule) => (
            <li key={rule.id} className="flex items-start justify-between gap-s20 border-t border-line py-s14 first:border-t-0 lg:nth-2:border-t-0">
              <div className="min-w-0">
                <h3 className="text-item text-ink">{ruleSentence(rule)}</h3>
                {rule.explanation ? <p className="pt-s4 text-body text-slate">{rule.explanation}</p> : null}
                <div className="flex flex-wrap gap-s4 pt-s8">
                  <Tag>{words(rule.rule_type)}</Tag>
                  <Tag>weight {rule.weight}</Tag>
                  {rule.active ? null : <Tag tone="attention">switched off</Tag>}
                </div>
              </div>
              {editable ? (
                <TextLink
                  type="button"
                  className="-my-s14 shrink-0"
                  aria-label={`edit ${ruleSentence(rule)}`}
                  onClick={() => setEditingId(rule.id)}
                >
                  edit
                </TextLink>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          as="h3"
          title="no rules here yet"
          description="Add one, and it shapes every outfit that is suggested from then on."
        />
      )}
      {rules.length > shown.length ? (
        <div className="pt-s20">
          <PillButton
            type="button"
            size="compact"
            variant="secondary"
            fullWidth={false}
            onClick={() => setShowAll(true)}
          >
            show all {rules.length}
          </PillButton>
        </div>
      ) : null}

      {editing ? (
        <RuleEditPanel
          key={editing.id}
          rule={editing}
          updateAction={updateAction}
          deleteAction={deleteAction}
          onClose={() => setEditingId(null)}
        />
      ) : null}
    </PageSection>
  );
}

function RuleEditPanel({
  rule,
  updateAction,
  deleteAction,
  onClose
}: {
  rule: StyleRuleListItem;
  updateAction: FormAction;
  deleteAction: FormAction;
  onClose: () => void;
}) {
  const formId = useId();
  const [subject, setSubject] = useState({ type: rule.subject_type, value: rule.subject_value });
  const [object, setObject] = useState({ type: rule.object_type, value: rule.object_value });
  const subjectHint = useStoredValueHint(subject.type, subject.value);
  const objectHint = useStoredValueHint(object.type, object.value);
  const [updateState, update, isUpdating] = useToastedAction(updateAction, "Style rule updated.", onClose);
  const [deleteState, remove] = useToastedAction(deleteAction, "Style rule deleted.", onClose);
  const problem = [updateState, deleteState].find((state) => state.status === "error")?.message;

  return (
    <SidePanel
      open
      onClose={onClose}
      title="edit this rule"
      description={ruleSentence(rule)}
      footer={
        <>
          <form action={remove} className="shrink-0">
            <input type="hidden" name="id" value={rule.id} />
            <DestructiveActionButton idleLabel="delete" pendingLabel="deleting" />
          </form>
          <PillButton type="submit" form={formId} size="compact" pending={isUpdating} pendingLabel="saving">
            save the rule
          </PillButton>
        </>
      }
    >
      <form id={formId} action={update} className="flex flex-col gap-s20">
        <input type="hidden" name="id" value={rule.id} />
        <Field label="kind of rule" name="rule_type" required defaultValue={rule.rule_type} />
        <div className="grid grid-cols-2 gap-s14">
          <Field
            label="first thing"
            name="subject_value"
            required
            hint={subjectHint}
            value={subject.value}
            onChange={(event) => setSubject({ ...subject, value: event.target.value })}
          />
          <Field
            label="is a"
            name="subject_type"
            required
            value={subject.type}
            onChange={(event) => setSubject({ ...subject, type: event.target.value })}
          />
        </div>
        <Field label="how they relate" name="predicate" required defaultValue={rule.predicate} />
        <div className="grid grid-cols-2 gap-s14">
          <Field
            label="second thing"
            name="object_value"
            required
            hint={objectHint}
            value={object.value}
            onChange={(event) => setObject({ ...object, value: event.target.value })}
          />
          <Field
            label="is a"
            name="object_type"
            required
            value={object.type}
            onChange={(event) => setObject({ ...object, type: event.target.value })}
          />
        </div>
        <Field
          label="weight"
          name="weight"
          type="number"
          step="0.01"
          required
          hint="A higher weight counts for more. 1 means always."
          defaultValue={String(rule.weight)}
        />
        <TextArea label="why it works" name="explanation" optional defaultValue={rule.explanation || ""} />
        <label className="flex min-h-11 items-center gap-s14 text-body text-ink">
          <input type="checkbox" name="active" defaultChecked={rule.active} className="size-5 accent-oxblood" />
          use this rule when suggesting outfits
        </label>
        {problem ? <FieldError>{problem}</FieldError> : null}
      </form>
    </SidePanel>
  );
}
