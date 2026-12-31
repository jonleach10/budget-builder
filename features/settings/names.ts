import { ignoreCase } from "@/features/categorize/text";

type NameCheck =
  | { ok: true; name: string }
  | { ok: false; message: string };

type Named = { id: string; name: string };

/** Equal for names that a list would show as the same one. */
export function nameKey(name: string): string {
  return ignoreCase(name.trim().replace(/\s+/g, " "));
}

export function duplicateName(noun: string): string {
  return `A ${noun} with this name already exists. Enter a different name.`;
}

/**
 * The schema only refuses an exact repeat, but two names that differ by case or
 * by a run of spaces would look like one. `noun` is what the messages call it.
 * `ownId` is the one being renamed, which can keep its name or change only its case.
 */
export function checkName(
  name: string,
  others: readonly Named[],
  { noun, ownId }: { noun: string; ownId?: string },
): NameCheck {
  const clean = name.trim();
  if (clean === "") return { ok: false, message: `Enter a ${noun} name.` };

  const taken = others.some(
    (other) => other.id !== ownId && nameKey(other.name) === nameKey(clean),
  );
  return taken
    ? { ok: false, message: duplicateName(noun) }
    : { ok: true, name: clean };
}
