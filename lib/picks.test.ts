import { test } from "node:test";
import assert from "node:assert/strict";
import { buildPickTable, futureSeasons } from "./picks.ts";

test("untraded picks stay with original team; traded picks move", () => {
  const table = buildPickTable(["2027", "2028"], 2, [1, 2, 3], [
    { season: "2027", round: 1, roster_id: 1, owner_id: 3, previous_owner_id: 1 },
  ]);
  assert.equal(table.length, 2 * 2 * 3);
  assert.equal(table.find((c) => c.season === "2027" && c.round === 1 && c.original === 1)?.owner, 3);
  assert.equal(table.find((c) => c.season === "2028" && c.round === 1 && c.original === 1)?.owner, 1);
  assert.equal(table.filter((c) => c.owner === 3).length, 5);
});

test("future seasons start after a completed draft", () => {
  assert.deepEqual(futureSeasons("2026", "post_season"), ["2027", "2028", "2029"]);
  assert.deepEqual(futureSeasons("2027", "pre_draft"), ["2027", "2028", "2029"]);
});
