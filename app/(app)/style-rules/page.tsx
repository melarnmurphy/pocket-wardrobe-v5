import { AuthenticationError } from "@/lib/auth";
import { AuthRequiredCard } from "@/components/auth-required-card";
import { PageHeader } from "@/components/garderobe";
import { ListPage } from "@/components/garderobe/templates";
import { StyleRuleTemplateForm } from "@/components/style-rule-template-form";
import { StyleRuleSection } from "@/components/style-rule-section";
import { listStyleRules } from "@/lib/domain/style-rules/service";
import {
  createStyleRuleFormAction,
  deleteStyleRuleFormAction,
  updateStyleRuleFormAction
} from "@/app/style-rules/actions";

export default async function StyleRulesPage() {
  try {
    const rules = await listStyleRules();
    const globalRules = rules.filter((rule) => rule.rule_scope === "global");
    const userRules = rules.filter((rule) => rule.rule_scope === "user");

    return (
      <ListPage
        header={
          <PageHeader
            title="style rules"
            summary={`${userRules.length} of your own · ${globalRules.length} shared · ${rules.filter((rule) => rule.active).length} switched on`}
            actions={<StyleRuleTemplateForm action={createStyleRuleFormAction} />}
          />
        }
      >
        <StyleRuleSection
          title="your rules"
          rules={userRules}
          editable
          updateAction={updateStyleRuleFormAction}
          deleteAction={deleteStyleRuleFormAction}
        />
        <StyleRuleSection
          title="rules everyone starts with"
          rules={globalRules}
          editable={false}
          updateAction={updateStyleRuleFormAction}
          deleteAction={deleteStyleRuleFormAction}
        />
      </ListPage>
    );
  } catch (error) {
    if (error instanceof AuthenticationError) {
      return (
        <AuthRequiredCard
          next="/style-rules"
          title="sign in to see your style rules"
          description="Your rules shape the outfits suggested to you. Sign in and you will come straight back here."
        />
      );
    }
    throw error;
  }
}
