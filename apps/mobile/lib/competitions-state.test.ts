import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import { editCompetitionSchema } from "@repin/validation";

test("pending edits stay open and approved edits are title-only", () => {
  const pending = editCompetitionSchema("pending");
  const approved = editCompetitionSchema("approved");
  assert.notEqual(pending, approved);
  assert.equal(
    approved.safeParse({ title: "Most miles · Dec" }).success,
    true,
  );
  assert.equal(
    approved.safeParse({ title: "Most miles · Dec", metric: "minutes" }).success,
    false,
  );
});
