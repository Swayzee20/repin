import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import {
  competitionErrorMessages,
  competitionsCopy,
  competitionsCopyFamilyIds,
  competitionsCopyStrings,
  competitionsRequestChipLabel,
  competitionsRowAccessibility,
  competitionsRowTitle,
} from "@repin/validation";

function assertNoGroup(label: string, value: unknown) {
  for (const text of competitionsCopyStrings(value)) {
    assert.equal(/\bgroups?\b/i.test(text), false, `${label}: ${text}`);
  }
}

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

test("COM/LST/FRM/ST copy ids are present and never say group", () => {
  for (const id of competitionsCopyFamilyIds) {
    assert.equal(id in competitionsCopy, true, id);
  }
  assertNoGroup("competitionsCopy", competitionsCopy);
  assert.equal(competitionsRowTitle(2), "Competitions · 2");
  assert.equal(competitionsRequestChipLabel(1), "1 request");
  assert.equal(competitionsRequestChipLabel(3), "3 requests");
  assert.match(competitionsRowAccessibility(2, 1), /1 request/);
  assert.equal(competitionsCopy["TST-06"], "Competition created");
  assert.equal(competitionsCopy["TST-07"], "Request sent to {owner}");
});
