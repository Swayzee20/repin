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

test("New competition reads crew role from the list payload, not a sample row", () => {
  const formScreen = source("../app/competitions/new.tsx");
  assert.match(formScreen, /listViewerRole|viewerRole/);
  assert.equal(formScreen.includes("sample?.viewer.role"), false);
  assert.match(formScreen, /roleParam === "owner"/);
  const list = source("./competitions/list.tsx");
  assert.match(list, /listViewerRole/);
  const pane = source("./competitions/competitions-pane.tsx");
  assert.match(pane, /viewerRole|listViewerRole/);
  assert.match(source("../lib/competitions-api.ts"), /viewerRole:/);
  const href = competitionsNewHref({ groupId: "g1", role: "owner", ownerName: "Ada Lovelace" });
  assert.equal(href.params.role, "owner");
  assert.equal(href.params.ownerName, "Ada Lovelace");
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

test("production competition screens never hardcode a person's name", () => {
  const files = [
    "../app/competitions/new.tsx",
    "../app/(tabs)/community/competitions/index.tsx",
    "../app/(tabs)/community/competitions/[competitionId].tsx",
    "./competitions/competitions-pane.tsx",
    "./competitions/list.tsx",
    "./competitions/form.tsx",
    "./competitions/detail.tsx",
    "./competitions/review.tsx",
    "./competitions/standings.tsx",
    "./competitions/winner-card.tsx",
    "./competitions/confirms.tsx",
    "../lib/competitions-api.ts",
    "../lib/competitions-detail-api.ts",
    "../lib/competitions-routes.ts",
    "../lib/use-competitions.ts",
    "../lib/competitions-form-state.ts",
    "../lib/competitions-detail-state.ts",
  ];
  for (const path of files) {
    const code = source(path);
    assert.equal(code.includes('"Josue"'), false, path);
    assert.equal(code.includes("'Josue'"), false, path);
    assert.equal(code.includes("creatorDisplayName"), false, path);
  }
  const payloadWired = [
    "../app/competitions/new.tsx",
    "../app/(tabs)/community/competitions/[competitionId].tsx",
    "./competitions/competitions-pane.tsx",
    "./competitions/list.tsx",
    "../lib/competitions-detail-state.ts",
  ];
  for (const path of payloadWired) {
    assert.match(
      source(path),
      /ownerDisplayName|competitionOwnerFirstName|ownerFirstNameFromList/,
      path,
    );
  }
  const creatorWired = [
    "../app/(tabs)/community/competitions/[competitionId].tsx",
    "./competitions/competitions-pane.tsx",
    "./competitions/review.tsx",
    "../lib/competitions-detail-state.ts",
  ];
  for (const path of creatorWired) {
    const code = source(path);
    assert.match(code, /createdByDisplayName/, path);
    assert.equal(code.includes("creatorDisplayName"), false, path);
  }
});
