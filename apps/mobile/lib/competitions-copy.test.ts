import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import {
  COMPETITION_OWNER_FALLBACK,
  competitionCreatorFirstName,
  competitionErrorMessages,
  competitionOwnerFirstName,
  competitionsCopy,
  competitionsCopyFamilyIds,
  competitionsCopyStrings,
  competitionsHomeCopy,
  competitionsHomeCopyFamilyIds,
  competitionsRequestChipLabel,
  competitionsRowAccessibility,
  competitionsRowTitle,
  emptyCompetitionsBody,
  requestSentToast,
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
  assert.equal(competitionsCopy["FRM-13"], "Tomorrow, 12:00 AM {zone}");
  assert.equal(competitionsCopy["FRM-13-today"], "Today, 12:00 AM {zone}");
  assert.equal(competitionErrorMessages.start_in_past, "Pick a start that's today or later.");
});

test("HOM copy ids are present and never say group", () => {
  for (const id of competitionsHomeCopyFamilyIds) {
    assert.equal(id in competitionsHomeCopy, true, id);
  }
  assertNoGroup("competitionsHomeCopy", competitionsHomeCopy);
  assert.equal(competitionsHomeCopy["HOM-01"], "Coming up");
  assert.equal(competitionsHomeCopy["HOM-04"], "Competition requests");
  assert.equal(competitionsHomeCopy["HOM-06"], "Starts {date} · you’re in");
  assert.equal(competitionsHomeCopy["VO-03"], "Competition requests, {N}");
});

test("owner copy uses the payload first name or a generic fallback", () => {
  assert.equal(COMPETITION_OWNER_FALLBACK, "the owner");
  assert.equal(competitionOwnerFirstName("Josue Flores"), "Josue");
  assert.equal(competitionOwnerFirstName("  Maya L. "), "Maya");
  assert.equal(competitionOwnerFirstName(null), "the owner");
  assert.equal(competitionOwnerFirstName(undefined), "the owner");
  assert.equal(competitionOwnerFirstName(""), "the owner");
  assert.equal(competitionCreatorFirstName("Maya L."), "Maya");
  assert.equal(competitionCreatorFirstName(null), "Member");
  assert.equal(competitionCreatorFirstName(""), "Member");
  assert.equal(competitionCreatorFirstName("   "), "Member");
  assert.equal(requestSentToast("the owner"), "Request sent to the owner");
  assert.match(emptyCompetitionsBody("member", "the owner"), /the owner/);
});
