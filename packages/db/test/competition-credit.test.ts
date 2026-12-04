import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import { competitionEntries, competitions } from "../src/schema";

test("competition tables are exported for the PR2 credit engine", () => {
  assert.equal(competitions.kind.name, "kind");
  assert.equal(competitions.approvalStatus.name, "approval_status");
  assert.equal(competitionEntries.finalValue.name, "final_value");
  assert.equal(competitionEntries.sourceSessionId.name, "source_session_id");
});
