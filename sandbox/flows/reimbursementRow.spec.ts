import { ownerApi } from "./ownerApi.ts";
import { SCREENS } from "./sidebar.ts";
import { expect, test } from "./test.ts";

/**
 * RMB-02: an app that doesn't know reimbursements still opens with one stored.
 * That's how it is before the screens for them are in, and after a rollback.
 */

type Row = { id: string; description: string; posted_on: string };

const UNPAIRED = "currency=eq.USD&hidden=is.false&transfer_pair_id=is.null&order=posted_on.desc&limit=1";

test("RMB-02 every screen opens with a reimbursement stored, and its row is still listed", async ({ page }) => {
  const api = await ownerApi(page);
  const one = async (query: string) =>
    (await api.read<Row>(`transactions?select=id,description,posted_on&${query}&${UNPAIRED}`))[0];
  const payment = await one("type=eq.spending&amount_minor=lte.-100");
  const moneyIn = await one("type=eq.income&amount_minor=gte.100");

  try {
    const saved = await api.send("POST", "rpc/set_reimbursement", {
      p_reimbursement_id: moneyIn.id,
      p_links: [{ payment_id: payment.id, amount_minor: 100, counted_minor: 100 }],
    });
    expect(saved.ok(), await saved.text()).toBe(true);
    expect(await api.read(`transactions?select=type&id=eq.${moneyIn.id}`)).toEqual([{ type: "reimbursement" }]);
    expect(await api.read(`reimbursement_links?select=amount_minor&payment_id=eq.${payment.id}`)).toEqual([
      { amount_minor: 100 },
    ]);

    for (const [name, path] of SCREENS) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1, name }), path).toBeVisible();
      // A screen keeps its heading when its rows can't be read.
      await expect(page.getByText("can't be loaded"), path).toHaveCount(0);
    }
    for (const { posted_on, description } of [payment, moneyIn]) {
      await page.goto(`/transactions?month=${posted_on.slice(0, 7)}`);
      await expect(page.getByText(description).first()).toBeVisible();
    }
  } finally {
    // As the seed had them, because other flows count its rows.
    await api.send("DELETE", `reimbursement_links?reimbursement_id=eq.${moneyIn.id}`);
    const back = await api.send("PATCH", `transactions?id=eq.${moneyIn.id}`, { type: "income" });
    expect(back.ok(), await back.text()).toBe(true);
  }
});
