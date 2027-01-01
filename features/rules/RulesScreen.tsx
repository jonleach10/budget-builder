"use client";

import { useOptimistic, useState } from "react";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { PageFrame } from "@/components/page-frame";
import { IconButton, OutlineButton } from "@/components/ui/action-buttons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice, useNotice } from "@/components/ui/notice";
import { useServerAction } from "@/hooks/use-server-action";
import type { ActionResult } from "@/lib/actionResult";
import type { Direction } from "@/lib/ordering";
import { AutoShareSection } from "./AutoShareSection";
import { DeleteRuleDialog } from "./DeleteRuleDialog";
import {
  withRuleChange,
  type RuleChange,
  type ShownRule,
  type ShownRules,
} from "./optimisticRules";
import { RuleDialog, type RuleFormActions } from "./RuleDialog";
import type { RuleItem, RulesScreenData } from "./rules";

const SUBTITLE =
  "Rules apply to future imports. To sort rows already in review, add a rule from the Review Inbox.";

/** What the screen asks for. Its page says who answers. */
export type RulesActions = RuleFormActions & {
  moveRule: (id: string, direction: Direction) => Promise<ActionResult>;
  deleteRule: (id: string) => Promise<ActionResult>;
};

type RuleActions = {
  busy: boolean;
  move: (rule: RuleItem, direction: Direction) => void;
  edit: (rule: RuleItem) => void;
  remove: (rule: RuleItem) => void;
};

/** A rule still being added has no stored ID, so its buttons wait for it. */
type RowProps = {
  rule: ShownRule;
  isFirst: boolean;
  isLast: boolean;
  actions: RuleActions;
};

function applyChange(data: ShownRules | null, change: RuleChange): ShownRules | null {
  return data === null ? null : withRuleChange(data, change);
}

function Gives({ rule }: { rule: RuleItem }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      <Badge quiet>{rule.typeLabel}</Badge>
      {rule.category !== null && <Badge>{rule.category}</Badge>}
    </div>
  );
}

function MoveButtons({ rule, isFirst, isLast, actions }: RowProps) {
  const busy = actions.busy || rule.pending === true;
  return (
    <>
      <IconButton
        label={`Move ${rule.value} up`}
        icon={ArrowUp}
        disabled={isFirst || busy}
        onClick={() => actions.move(rule, "up")}
      />
      <IconButton
        label={`Move ${rule.value} down`}
        icon={ArrowDown}
        disabled={isLast || busy}
        onClick={() => actions.move(rule, "down")}
      />
    </>
  );
}

function EditAndDelete({ rule, actions }: Pick<RowProps, "rule" | "actions">) {
  const pending = rule.pending === true;
  return (
    <>
      <OutlineButton disabled={pending} onClick={() => actions.edit(rule)}>
        Edit
      </OutlineButton>
      <IconButton
        label={`Delete ${rule.value}`}
        icon={Trash2}
        disabled={pending}
        onClick={() => actions.remove(rule)}
      />
    </>
  );
}

function RuleTable({
  caption,
  rules,
  actions,
}: {
  caption: string;
  rules: readonly ShownRule[];
  actions: RuleActions;
}) {
  return (
    <div className="hidden overflow-x-auto md:block">
      <table className="w-full min-w-[640px] table-fixed text-body-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-background text-left text-caption text-muted-foreground">
          <tr className="border-b border-border">
            <th scope="col" className="w-[172px] py-2.5 pr-4 pl-6 font-medium">
              Match
            </th>
            <th scope="col" className="px-2 py-2.5 font-medium">
              Value
            </th>
            <th scope="col" className="px-2 py-2.5 font-medium">
              Gives
            </th>
            <th
              scope="col"
              className="w-[208px] py-2.5 pr-6 pl-2 text-right font-medium">
              Actions
            </th>
          </tr>
        </thead>
        <tbody>
          {rules.map((rule, index) => (
            <tr key={rule.id} className="border-b border-border last:border-b-0">
              <td className="py-1.5 pr-4 pl-6">{rule.matchLabel}</td>
              <td className="px-2 py-1.5 font-eyebrow [overflow-wrap:anywhere]">
                {rule.value}
              </td>
              <td className="px-2 py-1.5">
                <Gives rule={rule} />
              </td>
              <td className="py-1.5 pr-6 pl-2">
                <div className="flex items-center justify-end gap-0.5">
                  <MoveButtons
                    rule={rule}
                    isFirst={index === 0}
                    isLast={index === rules.length - 1}
                    actions={actions}
                  />
                  <EditAndDelete rule={rule} actions={actions} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function RuleCards({
  rules,
  actions,
}: {
  rules: readonly ShownRule[];
  actions: RuleActions;
}) {
  return (
    <Card className="overflow-hidden md:hidden">
      <ul className="divide-y divide-border">
        {rules.map((rule, index) => (
          <li key={rule.id} className="flex flex-col gap-2 px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-caption text-muted-foreground">
                {rule.matchLabel}
              </span>
              <div className="flex gap-0.5">
                <MoveButtons
                  rule={rule}
                  isFirst={index === 0}
                  isLast={index === rules.length - 1}
                  actions={actions}
                />
              </div>
            </div>
            <span className="font-eyebrow text-body-sm [overflow-wrap:anywhere]">
              {rule.value}
            </span>
            <div className="flex items-center justify-between gap-3">
              <Gives rule={rule} />
              <div className="flex items-center gap-0.5">
                <EditAndDelete rule={rule} actions={actions} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function RuleGroup({
  title,
  hint,
  emptyText,
  rules,
  actions,
}: {
  title: string;
  hint: string;
  emptyText: string;
  rules: readonly ShownRule[];
  actions: RuleActions;
}) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 md:gap-0 md:overflow-hidden md:rounded-2xl md:bg-card md:shadow-glass">
      <div className="space-y-0.5 md:px-6 md:py-5">
        <h2 className="text-body font-medium text-ice-highlight">{title}</h2>
        <p className="text-caption text-muted-foreground">{hint}</p>
      </div>
      {rules.length === 0 ? (
        <p className="text-body-sm text-muted-foreground md:px-6 md:pb-5">
          {emptyText}
        </p>
      ) : (
        <>
          <RuleTable caption={title} rules={rules} actions={actions} />
          <RuleCards rules={rules} actions={actions} />
        </>
      )}
    </section>
  );
}

function NoRules({ onAdd }: { onAdd: () => void }) {
  return (
    <Card className="relative flex flex-col items-center overflow-hidden px-6 py-16 text-center">
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(var(--color-frost-wash)_1px,transparent_1px),linear-gradient(90deg,var(--color-frost-wash)_1px,transparent_1px)] mask-[radial-gradient(ellipse_at_center,black_20%,transparent_75%)] bg-size-[80px_80px]"
      />
      <div className="relative flex max-w-[420px] flex-col items-center gap-3">
        <h2 className="text-body font-medium text-ice-highlight">
          No Rules Yet
        </h2>
        <p className="text-body-sm text-moon-mist">
          Add a rule here, or create one by correcting a row in the review inbox.
        </p>
        <Button type="button" className="h-11 md:h-9" onClick={onAdd}>
          Add Rule
        </Button>
      </div>
    </Card>
  );
}

export function RulesScreen({
  data,
  actions,
}: {
  data: RulesScreenData | null;
  actions: RulesActions;
}) {
  const [editing, setEditing] = useState<RuleItem | "new" | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const { message: notice, show: setNotice, region } = useNotice();
  const { pending, run } = useServerAction();
  // A change shows at once and lasts until the server's lists arrive. If the
  // server refuses it, React drops it and the stored lists show again.
  const [shown, change] = useOptimistic<ShownRules | null, RuleChange>(
    data,
    applyChange,
  );

  if (shown === null) {
    return (
      <PageFrame title="Rules" subtitle={SUBTITLE}>
        <Notice
          message={{
            tone: "error",
            text: "The rules can't be loaded. Reload the page to try again.",
          }}
        />
      </PageFrame>
    );
  }

  const { idRules, textRules, categories, share } = shown;
  const hasRules = idRules.length + textRules.length > 0;

  const buttons: RuleActions = {
    busy: pending,
    edit: setEditing,
    remove: (rule) => setDeleting(rule.id),
    move(rule, direction) {
      setNotice(null);
      run(
        () => actions.moveRule(rule.id, direction),
        (result) => {
          if (!result.ok) setNotice({ tone: "error", text: result.message });
        },
        () => change({ kind: "move", id: rule.id, direction }),
      );
    },
  };

  return (
    <PageFrame
      title="Rules"
      subtitle={SUBTITLE}
      action={
        hasRules && (
          <Button
            type="button"
            className="h-11 w-full md:h-9 md:w-auto"
            onClick={() => setEditing("new")}>
            Add Rule
          </Button>
        )
      }>
      <Notice message={notice} region={region} />

      {hasRules ? (
        <>
          <RuleGroup
            title="ID Rules"
            hint="Tried first. An ID must match exactly."
            emptyText="No ID rules yet."
            rules={idRules}
            actions={buttons}
          />
          <RuleGroup
            title="Text Rules"
            hint="Tried after ID rules, top to bottom. The first match wins. If it has no category, the row goes to review. Case doesn't matter."
            emptyText="No text rules yet."
            rules={textRules}
            actions={buttons}
          />
        </>
      ) : (
        <NoRules onAdd={() => setEditing("new")} />
      )}

      {/* A past category or the bank type sorts rows with no rules, so the
          share shows under No Rules Yet too. */}
      <AutoShareSection share={share} />

      {/* Each dialog stays open, saving, until the server answers. The list
          behind it changes at once, so it's current when the dialog closes. */}
      <RuleDialog
        actions={actions}
        target={editing}
        categories={categories}
        onClose={() => setEditing(null)}
        onSaving={(form) =>
          editing !== null &&
          change(
            editing === "new"
              ? { kind: "add", form }
              : { kind: "edit", id: editing.id, form },
          )
        }
      />
      <DeleteRuleDialog
        ruleId={deleting}
        deleteRule={actions.deleteRule}
        onClose={() => setDeleting(null)}
        onDeleting={(id) => change({ kind: "delete", id })}
      />
    </PageFrame>
  );
}
