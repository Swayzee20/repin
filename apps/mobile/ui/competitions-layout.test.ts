import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import { COMPETITION_OPEN_CAP, COMPETITION_TITLE_MAX } from "@repin/validation";

test("competition layout constants from the shared contract", () => {
  assert.equal(COMPETITION_OPEN_CAP, 3);
  assert.equal(COMPETITION_TITLE_MAX, 60);
});
