import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

import { COMPETITION_OPEN_CAP, COMPETITION_TITLE_MAX } from "@repin/validation";

import { readdirSync } from "node:fs";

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
  assert.match(revamp, /groupedRowClipStyle\("only"\)/);
  assert.match(revamp, /selectedRowHighlightStyle\(\)/);
  const homeUi = source("./home.tsx");
  assert.equal(homeUi.includes("comingUpCard") && homeUi.includes("selectedCardInsetWidth"), false);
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

test("pushed competitions list and detail clear the transparent native title like Highlights", () => {
  const list = source("../app/(tabs)/community/competitions/index.tsx");
  const detail = source("../app/(tabs)/community/competitions/[competitionId].tsx");
  const pane = source("./competitions/competitions-pane.tsx");
  const form = source("../app/competitions/new.tsx");
  const api = source("../lib/competitions-api.ts");
  for (const screen of [list, detail]) {
    assert.match(screen, /from "expo-router\/react-navigation"/);
    assert.match(screen, /const insets = useSafeAreaInsets\(\);/);
    assert.match(screen, /const headerHeight = useHeaderHeight\(\);/);
    assert.equal((screen.match(/useHeaderHeight\(/g) ?? []).length, 1);
    assert.match(
      screen,
      /const headerClearance = titledPushedHeaderClearance\(\{\s+headerHeight,\s+platform: Platform\.OS,\s+safeTop: insets\.top,\s+strip,\s+\}\);/,
    );
    assert.match(screen, /tabScreenTopStyle\(insets\.top\)/);
    assert.match(screen, /paddingTop: headerClearance/);
    assert.match(screen, /pushedHeaderScreenOptions/);
    assert.equal(screen.includes("contentInsetAdjustmentBehavior"), false);
    assert.equal(screen.includes("automaticallyAdjustContentInsets"), false);
    assert.equal(screen.includes("contentOffset"), false);
    assert.equal(screen.includes("SectionList"), false);
  }
  assert.equal(pane.includes("titledPushedHeaderClearance"), false);
  assert.match(pane, /tabScreenTopStyle\(insets\.top\)/);
  assert.equal((list.match(/tabScreenTopStyle\(insets\.top\)/g) ?? []).length, 1);
  assert.equal((detail.match(/tabScreenTopStyle\(insets\.top\)/g) ?? []).length, 1);
  assert.match(form, /savingRef\.current/);
  assert.match(form, /if \(savingRef\.current\) return;/);
  assert.match(api, /One attempt\. POSTs are not idempotent/);
  assert.equal(api.includes("retry:"), false);
  assert.equal(api.includes(".retry("), false);
  const hook = source("../lib/use-competitions.ts");
  assert.match(hook, /useFocusEffect/);
  assert.match(hook, /getWorkoutDataRevision/);
  assert.match(hook, /mergeListResponses/);
  assert.match(source("../lib/competitions-detail-state.ts"), /uniqueCompetitionSummaries\(\[\.\.\.open\.cancelled/);
  assert.match(source("./competitions/list.tsx"), /section\.key\}:\$\{row\.id/);
  const detailApi = source("../lib/competitions-detail-api.ts");
  assert.match(detailApi, /suffix: "\/cancel"/);
  assert.match(detailApi, /stale: true, suffix: "\/cancel"/);
  const flash = source("../lib/competitions-flash.ts");
  const routes = source("../lib/competitions-routes.ts");
  const competitionForm = source("./competitions/form.tsx");
  assert.match(flash, /markWorkoutDataStale/);
  assert.match(flash, /rememberCancelledCompetition/);
  assert.match(routes, /export function navigateAfterCompetitionCancel/);
  assert.match(routes, /dismissTo/);
  assert.match(detail, /navigateAfterCompetitionCancel\(router, \{ groupId, twoPane: false \}\)/);
  assert.match(detail, /setCompetitionsFlash/);
  assert.match(detail, /rememberCancelledCompetition/);
  const cancelBlock = detail.slice(
    detail.indexOf('confirm.kind === "cancel"'),
    detail.indexOf("catch (actionError)"),
  );
  assert.match(cancelBlock, /navigateAfterCompetitionCancel/);
  assert.equal(detail.slice(detail.indexOf("catch (actionError)")).includes("navigateAfterCompetitionCancel"), false);
  assert.match(list, /consumeCompetitionsFlash/);
  assert.match(list, /CompetitionsToast/);
  assert.match(pane, /navigateAfterCompetitionCancel\(router, \{ groupId, twoPane: true \}\)/);
  assert.equal(pane.slice(pane.indexOf("catch (actionError)")).includes("navigateAfterCompetitionCancel"), false);
  const home = source("../app/(tabs)/(home)/index.tsx");
  const community = source("../app/(tabs)/community/index.tsx");
  assert.match(home, /getWorkoutDataRevision/);
  assert.match(home, /isFresh\(/);
  assert.match(community, /getWorkoutDataRevision/);
  assert.match(community, /isFresh\(/);
  assert.match(community, /competitionCount/);
  assert.match(competitionForm, /minimumDate=\{calendarMin\}/);
  assert.match(competitionForm, /startDateFromCalendarValue/);
  assert.match(competitionForm, /minCompetitionStart/);
  assert.match(hook, /peekCancelledCompetition/);
  assert.match(hook, /applyCancelledCompetitionToList/);
  const host = source("./competitions/competitions-pane.tsx");
  assert.match(host, /await load\(\)/);
  const pushedDetail = source("../app/(tabs)/community/competitions/[competitionId].tsx");
  assert.match(pushedDetail, /setDetail\(next\)/);
  assert.match(pushedDetail, /cancelCompetition/);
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
  assert.match(stack, /includeCommunityPushedScreens/);
  assert.match(stack, /name="competitions"/);
  assert.equal(stack.includes('name="competitions/index"'), false);
  assert.equal(stack.includes('name="competitions/[competitionId]"'), false);
  const communityLayout = source("../app/(tabs)/community/_layout.tsx");
  assert.match(communityLayout, /includeCommunityPushedScreens/);
  const homeLayout = source("../app/(tabs)/(home)/_layout.tsx");
  const profileLayout = source("../app/(tabs)/profile/_layout.tsx");
  assert.equal(homeLayout.includes("includeCommunityPushedScreens"), false);
  assert.equal(profileLayout.includes("includeCommunityPushedScreens"), false);
  const competitionsLayout = source("../app/(tabs)/community/competitions/_layout.tsx");
  assert.match(competitionsLayout, /name="index"/);
  assert.match(competitionsLayout, /name="\[competitionId\]"/);
  assert.match(competitionsLayout, /headerShown: false/);
  const communityDir = new URL("../app/(tabs)/community/", import.meta.url);
  const communityFiles = readdirSync(communityDir);
  assert.equal(communityFiles.includes("highlights.tsx"), true);
  assert.equal(communityFiles.includes("activity.tsx"), true);
  assert.equal(communityFiles.includes("competitions"), true);
  const competitionFiles = readdirSync(new URL("competitions/", communityDir));
  assert.equal(competitionFiles.includes("index.tsx"), true);
  assert.equal(competitionFiles.includes("[competitionId].tsx"), true);
  assert.equal(competitionFiles.includes("_layout.tsx"), true);
  const homeDir = readdirSync(new URL("../app/(tabs)/(home)/", import.meta.url));
  const profileDir = readdirSync(new URL("../app/(tabs)/profile/", import.meta.url));
  assert.equal(homeDir.includes("highlights.tsx"), false);
  assert.equal(profileDir.includes("highlights.tsx"), false);
  const standings = source("./competitions/standings.tsx");
  assert.equal(standings.includes("selectedCardInsetWidth"), false);
  assert.equal(standings.includes("selectedRowHighlightStyle"), false);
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
    "../lib/competitions-flash.ts",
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

test("check-in screens wire grid, today card, home progress, and highlights line", () => {
  const detail = source("./competitions/detail.tsx");
  const today = source("./competitions/checkin-today-card.tsx");
  const grid = source("./competitions/checkin-grid.tsx");
  const crew = source("./competitions/checkin-crew-progress.tsx");
  const form = source("./competitions/form.tsx");
  const home = source("./home.tsx");
  const feed = source("./components.tsx");
  const pane = source("./competitions/competitions-pane.tsx");
  const theme = source("./theme.ts");
  assert.match(detail, /CheckInTodayCard/);
  assert.match(detail, /CheckInCrewProgress/);
  assert.match(detail, /CheckInYourDays/);
  assert.match(detail, /CheckInSummaryCard/);
  assert.match(detail, /DET-13-CI|checkInJoinHelperFor/);
  assert.match(today, /minHeight: size\.hit/);
  assert.match(today, /VO-UNDO/);
  assert.match(grid, /accessibilityElementsHidden/);
  assert.match(crew, /orderCheckInStandings/);
  assert.match(form, /challengesCopy\["KND-02"\]/);
  assert.match(form, /challengesCopy\["KND-03"\]/);
  assert.match(home, /detailColor=\{row\.emphasis \? colors\.brandPressed/);
  assert.match(feed, /checkInHighlightLine/);
  assert.match(pane, /runCompetitionCheckIn/);
  assert.match(pane, /WorkoutDetailModal/);
  assert.match(theme, /checkInGrid/);
  assert.equal(theme.includes("ExpoStatusBar.getVerticalBarEdge"), false);
});
