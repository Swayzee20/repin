import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import {
  createCompetitionSchema,
  isKindEnabledInP1,
  listCompetitionsQuerySchema,
} from "@repin/validation";

test("competition route contract is exported for PR2", () => {
  assert.equal(typeof createCompetitionSchema.parse, "function");
  assert.equal(typeof listCompetitionsQuerySchema.parse, "function");
  assert.equal(isKindEnabledInP1("timed"), true);
  assert.equal(isKindEnabledInP1("race"), false);
});
