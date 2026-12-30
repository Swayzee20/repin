import assert from "node:assert/strict";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import {
  challengesCopy,
  challengesCopyFamilyIds,
  checkInActivityWording,
  checkInHighlightLine,
  checkInJoinHelper,
  competitionsCopyStrings,
} from "./index";

test("challenge copy ids never say group and join helper says post to this crew", () => {
  for (const id of challengesCopyFamilyIds) {
    assert.equal(id in challengesCopy, true, String(id));
  }
  for (const text of competitionsCopyStrings(challengesCopy)) {
    assert.equal(/\bgroups?\b/i.test(text), false, text);
  }
  for (const wording of Object.values(checkInActivityWording)) {
    for (const text of Object.values(wording)) {
      assert.equal(/\bgroups?\b/i.test(text), false, text);
    }
  }
  assert.equal(challengesCopy["KND-02"], "Leaderboard challenge");
  assert.equal(challengesCopy["KND-03"], "Check-in challenge");
  assert.equal(challengesCopy["CI-77"], challengesCopy["DET-13-CI"]);
  assert.equal(
    checkInJoinHelper("run"),
    "Once you join, runs you post to this crew check you in.",
  );
  assert.equal(checkInJoinHelper("any"), "Once you join, workouts you post to this crew check you in.");
  assert.equal(checkInActivityWording.any.verb, "Move");
  assert.equal(checkInActivityWording.any.tonal, "I moved, check in");
  assert.equal(challengesCopy["CI-51"], "{k} of {m} hit the goal");
  assert.equal(checkInHighlightLine("Checked in challenge title that is way too long", 3).includes("…"), true);
  assert.equal(checkInHighlightLine(undefined as unknown as string, Number.NaN), "Checked in to  · day 1");
});
