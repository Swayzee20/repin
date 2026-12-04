import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import { competitionErrorMessages } from "@repin/validation";

test("competition error copy says crew, never group", () => {
  const messages = Object.values(competitionErrorMessages);
  assert.equal(messages.length > 0, true);
  for (const message of messages) {
    assert.equal(message.toLowerCase().includes("group"), false, message);
  }
  assert.equal(
    messages.some((message) => message.toLowerCase().includes("crew")),
    true,
  );
});
