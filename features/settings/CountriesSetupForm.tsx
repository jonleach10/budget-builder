"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Check, Globe, Landmark, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuthError } from "@/features/auth/AuthCard";
import { useServerAction } from "@/hooks/use-server-action";
import { cn } from "@/lib/utils";
import type { Countries } from "./countries";
import { chooseCountriesAction } from "./countriesActions";
import { COUNTRY_CHOICES } from "./countriesText";

const ICONS: Record<Countries, LucideIcon> = {
  "us-only": Landmark,
  "us-and-germany": Globe,
};

/**
 * The step a new owner sees before any screen: two choices as glass tiles, each a real radio button,
 * so arrow keys move between them. Continue stays unavailable until one is chosen.
 */
export function CountriesSetupForm() {
  const router = useRouter();
  const { pending, run } = useServerAction();
  const [choice, setChoice] = useState<Countries | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (choice === null) return;
    setMessage(null);
    run(
      () => chooseCountriesAction(choice),
      (result) => {
        // Next, the owner adds the accounts their statements come from.
        if (result.ok) router.replace("/setup/accounts");
        else setMessage(result.message);
      },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <fieldset className="space-y-3">
        <legend className="sr-only">Countries</legend>
        {COUNTRY_CHOICES.map((option) => {
          const Icon = ICONS[option.value];
          const selected = choice === option.value;
          return (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-xl p-4 shadow-hairline transition-colors motion-reduce:transition-none",
                "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                selected
                  ? "bg-accent shadow-hairline-focus"
                  : "bg-frost-wash hover:bg-accent",
              )}>
              <input
                type="radio"
                name="countries"
                value={option.value}
                checked={selected}
                onChange={() => setChoice(option.value)}
                className="sr-only"
              />
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-frost-wash text-foreground shadow-hairline">
                <Icon className="size-5" strokeWidth={1.5} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-body-sm font-medium text-ice-highlight">
                  {option.label}
                </span>
                <span className="mt-0.5 block text-caption text-moon-mist">
                  {option.hint}
                </span>
              </span>
              {/* The selected tile also carries a check, so color isn't the only cue. */}
              <span
                aria-hidden="true"
                className={cn(
                  "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full shadow-hairline",
                  selected && "bg-foreground text-background",
                )}>
                {selected && <Check className="size-3.5" strokeWidth={2} />}
              </span>
            </label>
          );
        })}
      </fieldset>
      <AuthError message={message} />
      <Button
        type="submit"
        className="w-full"
        disabled={choice === null || pending}>
        {pending ? "Saving..." : "Continue"}
      </Button>
    </form>
  );
}
