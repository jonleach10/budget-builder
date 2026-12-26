import { ownerApi } from "./ownerApi.ts";
import { SCREENS } from "./sidebar.ts";
import { expect, test } from "./test.ts";

/**
 * SPL-01: a split through the database's real API. The check that parts add up
 * runs as the request ends, which the database tests can only stand in for. The
 * screens are opened too, because an app that doesn't know splits has to work
 * with one stored: before the form is in, and after a rollback.
 */

type Row = {
  id: string;
  description: string;
  posted_on: string;
  amount_minor: number;
  category_id: string;
  category_source: string;
};

test("SPL-01 parts that don't add up are refused, a split reads back with its row, and every screen opens", async ({
  page,
}) => {
  const api = await ownerApi(page);
  const [row] = await api.read<Row>(
    "transactions?select=id,description,posted_on,amount_minor,category_id,category_source" +
      "&type=eq.spending&category_id=not.is.null&suggested_category_id=is.null&amount_minor=lte.-300" +
      "&hidden=is.false&transfer_pair_id=is.null&order=posted_on.desc&limit=1",
  );
  const stored = () =>
    api.read(
      "transactions?select=type,category_id,transaction_parts(position,amount_minor,note)" +
        `&id=eq.${row.id}&transaction_parts.order=position`,
    );
  const split = (first: number, second: number) =>
    api.send("POST", "rpc/set_split", {
      p_transaction_id: row.id,
      p_parts: [
        { amount_minor: first, type: "spending", category_id: row.category_id, note: "SAMPLE PART" },
        { amount_minor: second, type: "personal" },
      ],
    });
  const before = await stored();

  try {
    const refused = await split(-100, row.amount_minor + 101);
    expect(refused.ok()).toBe(false);
    expect(await refused.json()).toMatchObject({ code: "23514", message: "The parts don't add up to the row." });
    expect(await stored()).toEqual(before);

    const saved = await split(-100, row.amount_minor + 100);
    expect(saved.ok(), await saved.text()).toBe(true);
    expect(await stored()).toEqual([
      {
        type: "split",
        category_id: null,
        transaction_parts: [
          { position: 0, amount_minor: -100, note: "SAMPLE PART" },
          { position: 1, amount_minor: row.amount_minor + 100, note: null },
        ],
      },
    ]);

    const edited = await api.send("PATCH", `transactions?id=eq.${row.id}`, { type: "income" });
    expect(await edited.json()).toMatchObject({ code: "23514", message: "Only a split row can have parts." });

    for (const [name, path] of SCREENS) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name }), path).toBeVisible();
      // A screen keeps its heading when its rows can't be read.
      await expect(page.getByText("can't be loaded"), path).toHaveCount(0);
    }
    await page.goto(`/transactions?month=${row.posted_on.slice(0, 7)}`);
    await expect(page.getByText(row.description).first()).toBeVisible();
  } finally {
    // As the seed had it, because other flows count its rows.
    await api.send("POST", "rpc/set_split", { p_transaction_id: row.id, p_parts: [] });
    await api.send("PATCH", `transactions?id=eq.${row.id}`, {
      category_id: row.category_id,
      category_source: row.category_source,
    });
  }
  expect(await stored()).toEqual(before);
});
