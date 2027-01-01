import { beforeEach, describe, expect, it } from "vitest";
import { readAllRows, type RowQuery } from "@/lib/readAllRows";
import { memoryClient } from "./memoryClient";
import { addRow, emptyTables, type MemoryTables } from "./memoryTables";

let tables: MemoryTables;
let client: ReturnType<typeof memoryClient>;

beforeEach(() => {
  tables = emptyTables();
  client = memoryClient(tables);
  const [checking, savings] = [false, true].map((is_savings) =>
    addRow(tables, "accounts", { name: "Made up", is_savings }),
  );
  [
    { account_id: checking.id, posted_on: "2026-03-02", amount_minor: -100, type: "spending" },
    { account_id: checking.id, posted_on: "2026-03-01", amount_minor: -200, type: null },
    { account_id: savings.id, posted_on: "2026-04-01", amount_minor: 300, type: "income", hidden: true },
  ].forEach((row) => addRow(tables, "transactions", row));
});

describe("a read of the demo's tables", () => {
  it("filters, orders and gives only the columns it's asked for", async () => {
    const { data, error } = await client
      .from("transactions")
      .select("posted_on, amount_minor")
      .gte("posted_on", "2026-03-01")
      .lt("posted_on", "2026-04-01")
      .order("posted_on");
    expect(error).toBeNull();
    expect(data).toEqual([
      { posted_on: "2026-03-01", amount_minor: -200 },
      { posted_on: "2026-03-02", amount_minor: -100 },
    ]);
  });

  it("never counts a null as equal, different or smaller", async () => {
    const typesWhere = async (filter: string) =>
      (await client.from("transactions").select("type").or(filter)).data?.map(({ type }) => type);
    expect(await typesWhere("type.eq.null")).toEqual([]);
    expect(await typesWhere("type.neq.income")).toEqual(["spending"]);
    expect(await typesWhere("type.is.null,and(type.eq.income,hidden.eq.true)")).toEqual([null, "income"]);
    expect(await typesWhere("type.not.is.null")).toEqual(["spending", "income"]);
  });

  it("joins a row's account, and picks rows by it when the join says so", async () => {
    const account = "account:accounts!transactions_user_id_account_id_fkey!inner(id)";
    const { data } = await client
      .from("transactions")
      .select(`amount_minor, ${account}`)
      .eq("account.is_savings", true);
    expect(data).toEqual([{ amount_minor: 300, account: { id: tables.rows.accounts[1].id } }]);
  });

  it("gives every page of a long read, counted", async () => {
    for (let minor = 0; minor < 2_400; minor += 1) addRow(tables, "categories", { name: String(minor) });
    const rows = await readAllRows(
      (options) =>
        client.from("categories").select("id, name", options) as unknown as RowQuery<{ id: string; name: string }>,
      ["id"],
    );
    expect(rows.map(({ name }) => name)).toEqual(Array.from({ length: 2_400 }, (_, minor) => String(minor)));
  });

  it("gives a copy, so a screen can't change what's stored", async () => {
    const { data } = await client.from("accounts").select("name").limit(1);
    (data as { name: string }[])[0].name = "Changed";
    expect(tables.rows.accounts[0].name).toBe("Made up");
  });

  it.each([
    ["a table it doesn't have", () => client.from("auth_users")],
    ["a column it doesn't have", () => client.from("accounts").select("id, iban")],
    ["a filter on a column it doesn't have", () => client.from("accounts").select("id").eq("iban", "x")],
    ["a join it doesn't know", () => client.from("accounts").select("id, rows:transactions!made_up_fkey(id)")],
    ["a filter word it doesn't know", () => client.from("accounts").select("id").or("name.ilike.a")],
  ])("refuses %s", (_what, ask) => {
    expect(ask).toThrow(/^The demo's data can't answer that: /);
  });

  it("refuses a function it doesn't have", async () => {
    await expect(client.rpc("set_split")).rejects.toThrow("there's no function set_split");
  });
});

it("gives the newest first when it's asked to, and only as many as it's asked for", async () => {
  const newest = (ascending: boolean) =>
    client.from("transactions").select("posted_on").order("posted_on", { ascending }).limit(1);
  expect((await newest(false)).data).toEqual([{ posted_on: "2026-04-01" }]);
  expect((await newest(true)).data).toEqual([{ posted_on: "2026-03-01" }]);
});
