import { CheckIcon, CircleIcon } from "@/components/icons";
import { passwordRules } from "@/lib/validation";

/** The rules for a new password, under its box. Each one ticks as it's met. */
export function PasswordRules({ password }: { password: string }) {
  return (
    <ul className="flex flex-col gap-1 pt-0.5">
      {passwordRules.map((rule) => {
        const met = rule.test(password);
        return (
          <li key={rule.id} className="flex items-center gap-2">
            {met ? (
              <CheckIcon width={16} height={16} className="shrink-0 text-status-hired" />
            ) : (
              <CircleIcon width={16} height={16} className="shrink-0 text-pencil" />
            )}
            <span className={met ? "text-ink" : undefined}>{rule.label}</span>
            <span className="sr-only">{met ? "(done)" : "(not yet)"}</span>
          </li>
        );
      })}
    </ul>
  );
}
