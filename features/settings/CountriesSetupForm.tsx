"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AuthError } from "@/features/auth/AuthCard";
import { useServerAction } from "@/hooks/use-server-action";
import { chooseCountriesAction } from "./countriesActions";
import type { Countries } from "./countries";

const CHOICES: readonly { value: Countries; label: string; hint: string }[] = [
  {
    value: "us-only",
    label: "US Only",
    hint: "Chase accounts and one budget in USD.",
  },
  {
    value: "us-and-germany",
    label: "US and Germany",
    hint: "Chase and Commerzbank accounts, a budget in USD and one in EUR, and a Combined view in USD.",
  },
];

/** A first version; the build step restyles it to the design system. */
export function CountriesSetupForm() {
  const router = useRouter();
  const { pending, run } = useServerAction();
  const [choice, setChoice] = useState<Countries | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function submit() {
    if (choice === null) return;
    run(
      () => chooseCountriesAction(choice),
      (result) => {
        if (result.ok) router.replace("/");
        else setMessage(result.message);
      },
    );
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="sr-only">Countries</legend>
        {CHOICES.map((option) => (
          <label key={option.value} className="flex items-start gap-3">
            <input
              type="radio"
              name="countries"
              value={option.value}
              checked={choice === option.value}
              onChange={() => setChoice(option.value)}
            />
            <span>
              <span className="block font-medium">{option.label}</span>
              <span className="block text-body-sm">{option.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <AuthError message={message} />
      <Button onClick={submit} disabled={choice === null || pending}>
        Continue
      </Button>
    </div>
  );
}
