import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import { COMPETITION_OPEN_CAP, COMPETITION_TITLE_MAX } from "@repin/validation";

import { communityContextRoute, isCommunityContextPane } from "../lib/community-revamp-layout";
import {
  competitionsCommunityParams,
  competitionsDetailHref,
  competitionsListHref,
  competitionsNewHref,
} from "../lib/competitions-routes";
import { selectedCardInsetWidth } from "./community-feed-layout";
import { size, spacing } from "./theme";

function source(name: string) {
  return readFileSync(new URL(name, import.meta.url), "utf8");
}

test("competition layout constants from the shared contract", () => {
  assert.equal(COMPETITION_OPEN_CAP, 3);
  assert.equal(COMPETITION_TITLE_MAX, 60);
});

test("Community competitions row sits 8 pt under entry row D and 12 pt above the board", () => {
  const revamp = source("./community-revamp.tsx");
  assert.equal(spacing.sm, 8);
  assert.equal(spacing.md, 12);
  assert.equal(size.primary, 52);
  assert.equal(selectedCardInsetWidth, 2);
  assert.match(revamp, /export const communityEntryRowGap = spacing\.sm/);
  assert.match(revamp, /export const communityBoardLabelGap = spacing\.md/);
  assert.match(revamp, /export const communityCompetitionsRowHeight = size\.primary/);
  assert.match(revamp, /export const communityCompetitionsRowGap = spacing\.sm/);
  assert.match(revamp, /export function CommunityCompetitionsRow/);
  assert.match(revamp, /communityCompetitionsRowHeight/);
  assert.match(revamp, /ownPostYouTagTextStyle/);
  assert.match(revamp, /tonalFeedChipStyle/);
  assert.match(revamp, /competitionsShown === true/);
  const community = source("../app/(tabs)/community/index.tsx");
  assert.match(community, /competitionCount != null/);
  assert.match(community, /CommunityCompetitionsRow/);
  assert.match(community, /competitionsRow=\{competitionsRow\}/);
  assert.match(community, /CompetitionsCommunityHost/);
  assert.match(community, /paneParam === "competitions"/);
  assert.equal((community.match(/competitionsRow=\{competitionsRow\}/g) ?? []).length, 2);
});

test("competitions routes, pane model, and modal stay on the approved names", () => {
  assert.equal(isCommunityContextPane("competitions"), true);
  assert.equal(communityContextRoute("competitions"), "/community/competitions");
  assert.deepEqual(competitionsListHref({ groupId: "g1", section: "requests" }), {
    pathname: "/community/competitions",
    params: { groupId: "g1", section: "requests" },
  });
  assert.deepEqual(competitionsDetailHref({ competitionId: "c1", groupId: "g1" }), {
    pathname: "/community/competitions/c1",
    params: { groupId: "g1" },
  });
  assert.equal(competitionsNewHref({ groupId: "g1", editId: "c1" }).pathname, "/competitions/new");
  assert.equal(competitionsCommunityParams({ groupId: "g1", competitionId: "c1" }).pane, "competitions");
  const layout = source("../app/_layout.tsx");
  assert.match(layout, /name="competitions\/new"/);
  const stack = source("./tab-root-stack.tsx");
  assert.match(stack, /name="competitions\/index"/);
  assert.match(stack, /name="competitions\/\[competitionId\]"/);
  const form = source("./competitions/form.tsx");
  assert.match(form, /kind="close"/);
  assert.equal(form.includes("getVerticalBarEdge"), false);
  const pane = source("./competitions/competitions-pane.tsx");
  assert.match(pane, /export function CompetitionsPane/);
  assert.match(pane, /export function CompetitionsCommunityHost/);
  const home = source("../app/(tabs)/(home)/index.tsx");
  assert.equal(home.includes("CompetitionsList"), false);
  assert.equal(home.includes("competitions-api"), false);
});
