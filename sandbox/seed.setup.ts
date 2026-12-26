import { expect, test as setup } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { importStatements } from "@/features/import/importStatements";
import { REDACTED } from "@/features/import/redact";
import { ignoreReports } from "@/features/monitoring/__fixtures__/fakeReporter";
import type { Countries } from "@/features/settings/countries";
import { fakeRates } from "./fakeRates.ts";
import {
  ACCOUNT_WITH_NO_ROWS,
  type GenerateOptions,
  generateStatements,
  PERSONAL_CARD_MERCHANT,
  SANDBOX_ACCOUNTS,
  type SandboxAccount,
  type SandboxFile,
  sandboxMonths,
  SORTED_CARD_MERCHANTS,
  US_ONLY_ACCOUNTS,
  US_ONLY_DATA,
} from "./generate.ts";
import { assertLocalSupabase } from "./guard.ts";
import { decideReimbursements, reimbursementStatements } from "./reimbursementRows.ts";
import { totpCode } from "./totp.ts";
import {
  type Credentials,
  NEW_OWNER,
  OWNER,
  type SandboxUser,
  SECOND_USER,
  SETUP_USER,
  saveTotpSecret,
  US_ONLY_OWNER,
} from "./users.ts";
import { applyWeirdRows, WEIRD_ROWS, type WeirdRows, weirdRowsIn } from "./weirdRows.ts";

const CATEGORIES = [
  "Groceries",
  "Dining",
  "Shopping",
  "Gas",
  "Health",
  "Home",
  "Entertainment",
  "Housing",
  "Insurance",
];

const US_BUDGET: Record<string, number> = {
  Groceries: 60_000,
  Dining: 20_000,
  Shopping: 25_000,
  Gas: 15_000,
  Housing: 185_000,
};

const DE_BUDGET: Record<string, number> = {
  Groceries: 40_000,
  Housing: 95_000,
  Insurance: 4_500,
};

/**
 * Made up, like every row here. It goes on last month's newest SAMPLE GROCER row,
 * which a rule puts in Groceries, a budgeted category, so Budget shows a label.
 */
const GROCERY_LABEL = "Weekly shop";

const SCHEMA_ATTEMPTS = 100;
const SCHEMA_WAIT_MS = 200;

/** PostgREST's codes for a database it can't reach yet or a schema it hasn't read. */
const SCHEMA_LOADING = new Set(["PGRST000", "PGRST001", "PGRST002", "PGRST205"]);

function check({ error }: { error: unknown }): void {
  if (error) throw error instanceof Error ? error : new Error(JSON.stringify(error));
}

function dataOf<Data>(result: { data: Data | null; error: unknown }): Data {
  check(result);
  if (result.data === null) throw new Error("Supabase returned no data.");
  return result.data;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} isn't set. Use npm run sandbox:seed.`);
  return value;
}

/** PostgREST reloads the schema a moment after `db reset` has returned. */
async function waitForSchema(client: SupabaseClient): Promise<void> {
  for (let attempt = 0; attempt < SCHEMA_ATTEMPTS; attempt += 1) {
    const { error } = await client.from("settings").select("user_id").limit(1);
    if (!SCHEMA_LOADING.has(error?.code ?? "")) return;
    await new Promise((resolve) => setTimeout(resolve, SCHEMA_WAIT_MS));
  }
  throw new Error("The local API never loaded the schema.");
}

/** Through the admin API, which works while signups stay closed. */
async function createUser(user: Credentials): Promise<void> {
  const admin = createClient(required("SANDBOX_URL"), required("SANDBOX_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  check(
    await admin.auth.admin.createUser({
      email: user.email,
      password: user.password,
      email_confirm: true,
    }),
  );
}

function userClient(): SupabaseClient {
  return createClient(required("SANDBOX_URL"), required("SANDBOX_PUBLISHABLE_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** The same calls the MFA setup page makes, so the session reaches `aal2` for real. */
async function signInWithMfa(client: SupabaseClient, user: SandboxUser): Promise<void> {
  check(
    await client.auth.signInWithPassword({
      email: user.email,
      password: user.password,
    }),
  );

  const { id, totp } = dataOf(
    await client.auth.mfa.enroll({ factorType: "totp", issuer: "Budget Builder" }),
  );
  check(
    await client.auth.mfa.challengeAndVerify({
      factorId: id,
      code: totpCode(totp.secret, Date.now() / 1000),
    }),
  );
  saveTotpSecret(user, totp.secret);
}

/** Names from SANDBOX_WEIRD_ROWS, comma-separated, refusing any it doesn't know. */
function weirdRowsAsked(): WeirdRows[] {
  const asked = (process.env.SANDBOX_WEIRD_ROWS ?? "").split(",").filter(Boolean);
  const unknown = asked.filter((name) => !(WEIRD_ROWS as readonly string[]).includes(name));
  if (unknown.length > 0) throw new Error(`No weird rows called ${unknown.join(", ")}.`);
  return weirdRowsIn(asked);
}

async function addCategories(client: SupabaseClient): Promise<Map<string, string>> {
  const rows = CATEGORIES.map((name, position) => ({ name, position }));
  const stored = dataOf(
    await client.from("categories").insert(rows).select("id, name"),
  );
  return new Map(stored.map(({ id, name }) => [name, id]));
}

/** From SANDBOX_SCALE, which only the benchmark sets. Unset, it's the default seed. */
function scaleAsked(): number | undefined {
  const text = process.env.SANDBOX_SCALE ?? "";
  if (text === "") return undefined;
  const scale = Number(text);
  if (!Number.isFinite(scale) || scale < 1) {
    throw new Error(`SANDBOX_SCALE is a number of 1 or more, not ${text}.`);
  }
  return scale;
}

/** The US budget every month, and Germany's too unless `germany` is false. */
async function addBudget(
  client: SupabaseClient,
  today: string,
  categoryIds: Map<string, string>,
  data: GenerateOptions = {},
): Promise<void> {
  const rowsFor = (country: "US" | "DE", budget: Record<string, number>) =>
    sandboxMonths(today, data).flatMap((month) =>
      Object.entries(budget).map(([name, amount_minor]) => ({
        month,
        country,
        category_id: categoryIds.get(name),
        amount_minor,
      })),
    );

  check(
    await client
      .from("budget_amounts")
      .insert([
        ...rowsFor("US", US_BUDGET),
        ...(data.germany === false ? [] : rowsFor("DE", DE_BUDGET)),
      ]),
  );
}

async function addAccounts(
  client: SupabaseClient,
  accounts: readonly SandboxAccount[],
): Promise<void> {
  check(
    await client.from("accounts").insert(
      accounts.map((account) => ({
        name: account.name,
        last_four: account.lastFour,
        format: account.format,
        currency: account.currency,
        country: account.country,
        is_savings: account.isSavings,
      })),
    ),
  );
}

async function addRules(
  client: SupabaseClient,
  categoryIds: Map<string, string>,
): Promise<void> {
  check(
    await client.from("rules").insert([
      {
        match_on: "descriptionStartsWith",
        value: "SAMPLE GROCER",
        position: 0,
        category_id: categoryIds.get("Groceries"),
      },
      {
        match_on: "descriptionStartsWith",
        value: "SAMPLE COFFEE",
        position: 1,
        category_id: categoryIds.get("Dining"),
      },
      {
        match_on: "descriptionStartsWith",
        value: "SAMPLE PAYROLL",
        position: 2,
        type: "income",
      },
      // So the card has Spending in 9 categories, and the Account page an Other.
      ...SORTED_CARD_MERCHANTS.map(({ name, category }, index) => ({
        match_on: "descriptionStartsWith",
        value: name,
        position: 3 + index,
        category_id: categoryIds.get(category),
      })),
      // So the Account page has a Personal total.
      {
        match_on: "descriptionStartsWith",
        value: PERSONAL_CARD_MERCHANT,
        position: 3 + SORTED_CARD_MERCHANTS.length,
        type: "personal",
      },
    ]),
  );
}

/** Statements through the real import, as the owner's countries allow. */
async function importFiles(
  client: SupabaseClient,
  today: string,
  countries: Countries,
  statements: readonly SandboxFile[],
): Promise<void> {
  const files = statements.map(({ name, text }) => ({
    name,
    size: text.length,
    text: async () => text,
  }));
  const result = await importStatements({
    files,
    client,
    fetch: fakeRates,
    report: ignoreReports,
    today,
    countries,
  });

  expect(result).toMatchObject({ ok: true, fileCount: files.length });
  if (result.ok) console.log(JSON.stringify(result.summary));
}

/** The owner's label, saved the way Edit Row saves one, on a stored row. */
async function labelGroceryRow(
  client: SupabaseClient,
  today: string,
  groceriesId: string | undefined,
): Promise<void> {
  const [month, next] = sandboxMonths(today).slice(-2);
  const found = dataOf(
    await client
      .from("transactions")
      .select("id")
      .eq("category_id", groceriesId)
      .like("description", "SAMPLE GROCER%")
      .gte("posted_on", `${month}-01`)
      .lt("posted_on", `${next}-01`)
      .order("posted_on", { ascending: false })
      .order("id")
      .limit(1),
  );
  if (found.length === 0) throw new Error("No grocery row to label last month.");

  const labeled = dataOf(
    await client
      .from("transactions")
      .update({ note: GROCERY_LABEL })
      .eq("id", found[0].id)
      .select("id"),
  );
  expect(labeled).toHaveLength(1);
}

/**
 * The card's rows with no merchant key, given a category the way Edit Row gives
 * one, since no rule can match them. The Account page then lists No Merchant
 * among the card's merchants. The Girokonto's No Merchant rows stay in review.
 */
async function decideCardNoMerchantRows(
  client: SupabaseClient,
  shoppingId: string | undefined,
): Promise<void> {
  const [card] = dataOf(
    await client.from("accounts").select("id").eq("name", "Sandbox Card"),
  );
  if (card === undefined) throw new Error("No Sandbox Card to decide rows on.");
  const decided = dataOf(
    await client
      .from("transactions")
      .update({ category_id: shoppingId, category_source: "manual" })
      .eq("account_id", card.id)
      .eq("description", REDACTED)
      .select("id"),
  );
  if (decided.length === 0) throw new Error("No card row with no merchant key to decide.");
}

/**
 * An owner with the default seed's categories, rules, budget and imported rows,
 * then the edits an owner makes by hand: a label and the card's No Merchant rows.
 */
async function seedOwner(
  user: SandboxUser,
  countries: Countries,
  accounts: readonly SandboxAccount[],
  data: GenerateOptions = {},
): Promise<{ client: SupabaseClient; today: string; categoryIds: Map<string, string> }> {
  await createUser(user);
  const client = userClient();
  await signInWithMfa(client, user);
  await waitForSchema(client);

  check(await client.from("settings").insert({ base_currency: "USD", countries }));
  await addAccounts(client, accounts);
  const categoryIds = await addCategories(client);
  await addRules(client, categoryIds);

  const today = new Date().toLocaleDateString("en-CA");
  await addBudget(client, today, categoryIds, data);
  await importFiles(client, today, countries, generateStatements(today, data));

  await labelGroceryRow(client, today, categoryIds.get("Groceries"));
  await decideCardNoMerchantRows(client, categoryIds.get("Shopping"));
  return { client, today, categoryIds };
}

setup("seed the fake owner's data", async () => {
  assertLocalSupabase(required("SANDBOX_URL"));
  const weirdRows = weirdRowsAsked();

  const scale = scaleAsked();
  const { client, today, categoryIds } = await seedOwner(
    OWNER,
    "us-and-germany",
    [...SANDBOX_ACCOUNTS, ACCOUNT_WITH_NO_ROWS],
    { scale },
  );

  // Not in the benchmark's data, whose months can reach these and whose runs are compared.
  if (scale === undefined) {
    await importFiles(client, today, "us-and-germany", reimbursementStatements(today));
    await decideReimbursements(client, categoryIds.get("Dining"));
  }

  // Only on request, after everything the normal seed gives.
  await applyWeirdRows(client, today, weirdRows);
  if (weirdRows.length > 0) console.log(`Weird rows: ${weirdRows.join(", ")}`);
});

/** Chose US Only, with the Chase accounts alone and a year of their rows. */
setup("seed the US Only owner", async () => {
  assertLocalSupabase(required("SANDBOX_URL"));

  await seedOwner(US_ONLY_OWNER, "us-only", US_ONLY_ACCOUNTS, {
    ...US_ONLY_DATA,
    scale: scaleAsked(),
  });
});

/**
 * Signs up with MFA like the owner, and is given only a settings row, so it
 * lands on the Overview, not the setup step: no accounts or rows.
 */
setup("seed the second user", async () => {
  assertLocalSupabase(required("SANDBOX_URL"));

  await createUser(SECOND_USER);
  const client = userClient();
  await signInWithMfa(client, SECOND_USER);
  check(
    await client
      .from("settings")
      .insert({ base_currency: "USD", countries: "us-and-germany" }),
  );
});

/** Signs up with MFA, and is given nothing, so signing in opens the setup step. */
setup("seed the new owner", async () => {
  assertLocalSupabase(required("SANDBOX_URL"));

  await createUser(NEW_OWNER);
  await signInWithMfa(userClient(), NEW_OWNER);
});

/** A password and nothing else: no authenticator, settings, accounts or rows. */
setup("seed the setup user", async () => {
  assertLocalSupabase(required("SANDBOX_URL"));

  await createUser(SETUP_USER);
});

