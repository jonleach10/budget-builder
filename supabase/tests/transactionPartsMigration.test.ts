import { describe, expect, it } from "vitest";
import {
  applyMigration,
  createDatabaseBefore,
  insertLinkedRows,
  insertSplitRow,
  insertUser,
  OWNER,
  schemaOf,
  splitIdOf,
  undoLinesIn,
} from "./harness";

const MIGRATION = "20261227110000_transaction_parts.sql";

// Each builds a database from the migrations, which takes seconds on a busy machine.
describe("the migration that adds split rows", { timeout: 30_000 }, () => {
  it("changes no stored row, linked ones included", async () => {
    const own = await createDatabaseBefore(MIGRATION);
    await own.exec(insertUser(OWNER));
    await own.exec(insertLinkedRows(OWNER));
    const stored = async () => (await own.query("select * from public.transactions order by id")).rows;
    const before = await stored();

    await applyMigration(own, MIGRATION);

    expect(before).toHaveLength(3);
    expect(await stored()).toEqual(before);
    await own.close();
  });

  it("can be undone with its own lines, which bring back the old schema and send split rows to review", async () => {
    const own = await createDatabaseBefore(MIGRATION);
    const before = await schemaOf(own);
    await own.exec(insertUser(OWNER));
    await applyMigration(own, MIGRATION);
    await own.exec(insertSplitRow(OWNER));

    await own.exec(undoLinesIn(MIGRATION));

    expect(await schemaOf(own)).toEqual(before);
    const { rows } = await own.query("select type, category_id from public.transactions where id = $1", [
      splitIdOf(OWNER),
    ]);
    expect(rows).toEqual([{ type: "spending", category_id: null }]);
    await own.close();
  });
});
