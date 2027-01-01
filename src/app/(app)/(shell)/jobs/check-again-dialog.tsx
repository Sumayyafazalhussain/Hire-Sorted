"use client";

import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { costText, scoringCost } from "@/lib/ai/scores";
import { useStore } from "@/lib/store";
import type { CheckAgain } from "./actions";

const inQuotes = (labels: string[]) => {
  const all = labels.map((label) => `“${label}”`);
  return all.length === 1 ? all[0] : `${all.slice(0, -1).join(", ")} and ${all.at(-1)}`;
};

/** Before a change that makes the AI check people again: how many, for what, and about what it costs. */
export function CheckAgainDialog({ ask, saving, onSave, onCancel }: { ask: CheckAgain | null; saving: boolean; onSave: (when: "now" | "later") => void; onCancel: () => void }) {
  const { ai } = useStore().settings;
  const people = ask ? `${ask.people} ${ask.people === 1 ? "person" : "people"}` : "";
  const one = ask?.people === 1;
  return (
    <Dialog
      open={ask !== null}
      onClose={onCancel}
      title={`Check ${people} again?`}
      compact
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
          <Button variant={ai ? "secondary" : "primary"} onClick={() => onSave("later")} disabled={saving}>
            {ai ? "Save, check later" : "Save anyway"}
          </Button>
          {ai ? (
            <Button onClick={() => onSave("now")} busy={saving}>
              Save and check
            </Button>
          ) : null}
        </>
      }
    >
      {ask ? (
        <div className="flex flex-col gap-3 text-[15px] leading-relaxed text-ink-soft">
          {ask.requirements.length ? (
            <p>
              {inQuotes(ask.requirements)} {ask.requirements.length === 1 ? "is" : "are"} new or changed, so {people} with a score{" "}
              {one ? "has" : "have"} to be checked for {ask.requirements.length === 1 ? "it" : "them"}.{" "}
              <strong className="text-ink">Until then, {one ? "this person has" : "they have"} no score for this job.</strong>
            </p>
          ) : null}
          {ask.title ? (
            <p>The job title is new, so the AI has to find out again which of their earlier jobs are relevant.{ask.requirements.length ? "" : " Their scores stay."}</p>
          ) : null}
          <p>
            {ai
              ? `This costs ${costText(scoringCost(ai.provider, ask.people, ask.requirements.length))} on a paid plan. The other requirements aren’t checked again.`
              : "No AI key is added, so nobody can be checked right now."}
          </p>
        </div>
      ) : null}
    </Dialog>
  );
}
