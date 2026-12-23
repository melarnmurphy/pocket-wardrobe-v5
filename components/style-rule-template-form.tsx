"use client";

import { useState } from "react";
import {
  RULE_TEMPLATES,
  STRENGTH_WEIGHTS,
  type BlankDef,
  type RuleTemplate,
  type Strength,
  type TemplateCategory
} from "@/lib/domain/style-rules/templates";
import { FieldError, HairlineListRow, PillButton, SegmentedChips, SidePanel } from "@/components/garderobe";
import { StyleRuleBlankInput } from "@/components/style-rule-blank-input";
import { useToastedAction, type FormAction } from "@/lib/ui/use-toasted-action";

const CATEGORY_LABELS: Record<TemplateCategory, string> = {
  layering: "layering",
  colour: "colour",
  occasions: "occasions",
  season: "season and weather",
  silhouette: "shape"
};

const CATEGORIES = Object.keys(CATEGORY_LABELS) as TemplateCategory[];
const STRENGTHS = (Object.keys(STRENGTH_WEIGHTS) as Strength[]).map((value) => ({ value, label: value }));

type BlankValues = [string, string];

function blankValue(blank: BlankDef, typed: string) {
  return blank.kind === "fixed" ? blank.value : typed.trim();
}

/** Fills the sentence in, leaving "..." where nothing has been typed. */
function completeSentence(template: RuleTemplate, values: BlankValues) {
  const typed = template.blanks.flatMap((blank, index) => (blank.kind === "fixed" ? [] : [values[index].trim()]));
  return template.sentence.replace(/___/g, () => typed.shift() || "...");
}

/** The button that opens the form for a personal rule, and the panel it opens. */
export function StyleRuleTemplateForm({ action }: { action: FormAction }) {
  const [open, setOpen] = useState(false);
  const [template, setTemplate] = useState<RuleTemplate | null>(null);

  function close() {
    setOpen(false);
    setTemplate(null);
  }

  return (
    <>
      <PillButton type="button" size="compact" fullWidth={false} onClick={() => setOpen(true)}>
        add a rule
      </PillButton>
      <SidePanel
        open={open}
        onClose={close}
        title={template ? "fill in the blanks" : "add a rule"}
        description={template ? undefined : "Pick the sentence that sounds like you."}
      >
        {template ? (
          <RuleForm
            key={template.id}
            template={template}
            action={action}
            onBack={() => setTemplate(null)}
            onSaved={close}
          />
        ) : (
          <TemplateList onChoose={setTemplate} />
        )}
      </SidePanel>
    </>
  );
}

function TemplateList({ onChoose }: { onChoose: (template: RuleTemplate) => void }) {
  return CATEGORIES.map((category) => {
    const templates = RULE_TEMPLATES.filter((template) => template.category === category);
    return (
      <section key={category} className="pt-s20">
        <h3 className="border-b border-line-section pb-s8 text-body text-slate">{CATEGORY_LABELS[category]}</h3>
        {templates.map((template, index) => (
          <button
            key={template.id}
            type="button"
            onClick={() => onChoose(template)}
            className="group/row w-full text-left"
          >
            <HairlineListRow last={index === templates.length - 1} title={template.sentence.replace(/___/g, "...")} />
          </button>
        ))}
      </section>
    );
  });
}

function RuleForm({
  template,
  action,
  onBack,
  onSaved
}: {
  template: RuleTemplate;
  action: FormAction;
  onBack: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState<BlankValues>(["", ""]);
  const [strength, setStrength] = useState<Strength>("often");
  const [state, formAction, isPending] = useToastedAction(action, "Style rule saved.", onSaved);

  const sentence = completeSentence(template, values);
  const isComplete = template.blanks.every((blank, index) => blankValue(blank, values[index]) !== "");
  const types = [template.subject_type, template.object_type];

  function setValue(index: number, value: string) {
    setValues((current) => (index === 0 ? [value, current[1]] : [current[0], value]));
  }

  return (
    <form action={formAction} className="flex flex-col gap-s32">
      <input type="hidden" name="rule_type" value={template.rule_type} />
      <input type="hidden" name="subject_type" value={template.subject_type} />
      <input type="hidden" name="subject_value" value={blankValue(template.blanks[0], values[0])} />
      <input type="hidden" name="predicate" value={template.predicate} />
      <input type="hidden" name="object_type" value={template.object_type} />
      <input type="hidden" name="object_value" value={blankValue(template.blanks[1], values[1])} />
      <input type="hidden" name="weight" value={STRENGTH_WEIGHTS[strength]} />
      <input type="hidden" name="explanation" value={`${sentence}, ${strength}`} />
      <input type="hidden" name="active" value="on" />

      <p className="text-section text-balance text-ink">{sentence}</p>

      {template.blanks.map((blank, index) => {
        if (blank.kind === "text") {
          return (
            <StyleRuleBlankInput
              key={index}
              blank={blank}
              valueType={types[index]}
              value={values[index]}
              onChange={(value) => setValue(index, value)}
            />
          );
        }
        if (blank.kind === "pick") {
          return (
            <SegmentedChips
              key={index}
              legend={blank.label}
              options={blank.options.map((option) => ({ value: option, label: option }))}
              value={values[index]}
              onChange={(value) => setValue(index, value)}
            />
          );
        }
        return null;
      })}

      <SegmentedChips legend="how often?" options={STRENGTHS} value={strength} onChange={setStrength} />

      {state.status === "error" && state.message ? <FieldError>{state.message}</FieldError> : null}
      <div className="flex gap-s8">
        <PillButton type="button" size="compact" variant="secondary" onClick={onBack}>
          choose another
        </PillButton>
        <PillButton type="submit" size="compact" disabled={!isComplete} pending={isPending} pendingLabel="saving">
          save the rule
        </PillButton>
      </div>
    </form>
  );
}
