import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import {
  competitionsCopyStrings,
  competitionsDetailCopy,
  competitionsDetailCopyFamilyIds,
  formatWinnerNames,
  leaveToast,
} from "@repin/validation";

test("REV/DET/WIN/ADD copy ids are present and never say group", () => {
  for (const id of competitionsDetailCopyFamilyIds) {
    assert.equal(id in competitionsDetailCopy, true, id);
  }
  for (const text of competitionsCopyStrings(competitionsDetailCopy)) {
    assert.equal(/\bgroups?\b/i.test(text), false, text);
  }
  assert.equal(competitionsDetailCopy["TST-01"], "Competition approved");
  assert.equal(
    competitionsDetailCopy["REV-04"],
    "You can edit or withdraw it while it waits. If it isn’t approved by the start date, it expires.",
  );
  assert.equal(competitionsDetailCopy["TST-08"], "Competition cancelled");
  assert.equal(competitionsDetailCopy["TST-09"], "Entry removed");
  assert.equal(competitionsDetailCopy["ADD-05"], "Keep it");
  assert.equal(competitionsDetailCopy["ADD-06"], "Cancel it");
  assert.equal(formatWinnerNames(["Maya", "Sam", "Alex"]), "Maya, Sam, and Alex won");
  assert.equal(leaveToast("Most miles · Nov"), "You left Most miles · Nov");
  assert.equal(leaveToast("Year-end most active days challenge"), "You left the competition");
});
