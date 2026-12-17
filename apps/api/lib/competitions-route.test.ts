import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

/* eslint-disable @typescript-eslint/no-floating-promises */

import {
  createCompetitionSchema,
  isKindEnabledInP1,
  listCompetitionsQuerySchema,
} from "@repin/validation";

const routeDir = fileURLToPath(new URL("../app/api/groups/[id]/competitions", import.meta.url));
const listRoute = readFileSync(new URL("../app/api/groups/[id]/competitions/route.ts", import.meta.url), "utf8");
const detailRoute = readFileSync(new URL("../app/api/groups/[id]/competitions/[cid]/route.ts", import.meta.url), "utf8");
const helper = readFileSync(new URL("./competitions-route.ts", import.meta.url), "utf8");
const home = readFileSync(new URL("../app/api/home/route.ts", import.meta.url), "utf8");
const dbCompetitions = readFileSync(fileURLToPath(new URL("../../../packages/db/src/competitions.ts", import.meta.url)), "utf8");
const competitionTypes = readFileSync(fileURLToPath(new URL("../../../packages/types/src/index.ts", import.meta.url)), "utf8");

function collectRoutes(dir: string, files: string[] = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) collectRoutes(path, files);
    else if (entry.name === "route.ts") files.push(path);
  }
  return files;
}

test("competition route contract is exported for PR2", () => {
  assert.equal(typeof createCompetitionSchema.parse, "function");
  assert.equal(typeof listCompetitionsQuerySchema.parse, "function");
  assert.equal(isKindEnabledInP1("timed"), true);
  assert.equal(isKindEnabledInP1("checkin"), true);
  assert.equal(isKindEnabledInP1("race"), false);
});

test("every competitions route 404s when the flag is off and never uses 403", () => {
  const routes = collectRoutes(routeDir);
  assert.ok(routes.length >= 11, `expected the route table, found ${routes.length}`);
  for (const file of routes) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /requireApplicationUser/);
    assert.match(source, /"Cache-Control": "no-store"/);
    assert.match(source, /competitionNotFound|not_found/);
    assert.equal(source.includes("status: 403"), false, file);
    assert.equal(source.includes("BYPASSRLS"), false, file);
  }
  assert.match(helper, /error: "not_found"/);
  assert.match(dbCompetitions, /COMPETITIONS_ENABLED/);
  assert.match(dbCompetitions, /to_regclass\('public.competitions'\)/);
  assert.match(listRoute, /listCompetitionsForMember/);
  assert.match(listRoute, /createCompetitionForMember/);
  assert.match(detailRoute, /getCompetitionDetailForMember/);
});

test("Home and board fields are additive and omitted when competitions are unavailable", () => {
  assert.match(home, /getHomeCompetitionFields/);
  assert.match(home, /\.\.\.competitionFields/);
  assert.match(dbCompetitions, /competitionRequestCount/);
  assert.match(dbCompetitions, /getBoardCompetitionFields/);
  assert.equal(dbCompetitions.includes("bypassrls"), false);
});

test("list and detail fill createdByDisplayName and optional ownerDisplayName", () => {
  assert.match(dbCompetitions, /createdByDisplayName: input.createdByDisplayName/);
  assert.match(dbCompetitions, /ownerDisplayName: input.ownerDisplayName/);
  assert.match(dbCompetitions, /ownerDisplayName: names.get\(input.membership.ownerId\)/);
  assert.match(dbCompetitions, /const ownerDisplayName = names.get\(membership.ownerId\)/);
  assert.equal(dbCompetitions.includes("creatorDisplayName"), false);
  assert.match(competitionTypes, /createdByDisplayName\?: string \| null/);
  assert.match(competitionTypes, /ownerDisplayName\?: string \| null/);
  assert.equal(competitionTypes.includes("creatorDisplayName"), false);
});

test("list and detail payloads include cancelledAt additively from competitions.cancelled_at", () => {
  assert.match(dbCompetitions, /cancelledAt: input.row.cancelledAt\?\.toISOString\(\) \?\? null/);
  assert.match(competitionTypes, /cancelledAt\?: string \| null/);
});

test("list GET passes open/ended into the db helper so cancelled is not returned twice", () => {
  assert.match(listRoute, /state: query\.data\.state/);
  assert.match(dbCompetitions, /input\.state === "open"/);
  assert.match(dbCompetitions, /input\.state === "ended"/);
  assert.match(dbCompetitions, /empty\.cancelled = \[\]/);
});

test("create and approve treat today as allowed using the competition time zone, not a timestamp", () => {
  assert.match(dbCompetitions, /assertStartDayAllowed/);
  assert.match(dbCompetitions, /competitionStartDayHasPassed/);
  assert.equal(dbCompetitions.includes("new Date(input.data.startsAt).getTime() <= now.getTime()"), false);
  assert.equal(dbCompetitions.includes("now.getTime() >= row.startsAt.getTime()"), false);
  assert.match(listRoute, /parseCreateCompetition/);
});

test("cancel writes cancelled_at in one transaction and never opens a second pool connection", () => {
  const start = dbCompetitions.indexOf("export async function cancelCompetitionForMember");
  const end = dbCompetitions.indexOf("export async function removeCompetitionEntryForMember");
  assert.ok(start >= 0 && end > start);
  const body = dbCompetitions.slice(start, end);
  assert.match(body, /getDatabase\(\)\.transaction/);
  assert.equal((body.match(/getDatabase\(\)/g) ?? []).length, 1);
  assert.match(body, /state: "cancelled"/);
  assert.match(body, /cancelledAt: now/);
  assert.match(body, /database: transaction/);
  assert.equal(body.includes("listBlockedUsersForMember("), false);
});

test("check-in route posts and deletes { which } and create always writes auto_credit true", () => {
  const checkInRoute = readFileSync(
    new URL("../app/api/groups/[id]/competitions/[cid]/check-in/route.ts", import.meta.url),
    "utf8",
  );
  assert.match(checkInRoute, /checkInRequestSchema/);
  assert.match(checkInRoute, /checkInForMember/);
  assert.match(checkInRoute, /undoCheckInForMember/);
  assert.match(checkInRoute, /export async function POST/);
  assert.match(checkInRoute, /export async function DELETE/);
  assert.equal(checkInRoute.includes("status: 403"), false);
  assert.match(dbCompetitions, /autoCredit: input.kind === "checkin" \? true : false/);
  assert.match(dbCompetitions, /allowManual: input.kind === "checkin" \? input.allowManual \?\? true : true/);
  assert.match(dbCompetitions, /snapshotCheckInProgress/);
  assert.match(dbCompetitions, /finalRank: null/);
  assert.match(dbCompetitions, /listCheckInCreditsForSessions/);
  assert.match(competitionTypes, /checkinCredit\?: \{ title: string; day: number \}/);
  assert.match(competitionTypes, /canCheckIn\?: boolean/);
  assert.match(competitionTypes, /progress\?: HomeCompetitionCheckInProgress/);
  const checkInStart = dbCompetitions.indexOf("export async function checkInForMember");
  const undoStart = dbCompetitions.indexOf("export async function undoCheckInForMember");
  const creditsStart = dbCompetitions.indexOf("export async function listCheckInCreditsForSessions");
  assert.ok(checkInStart >= 0 && undoStart > checkInStart && creditsStart > undoStart);
  const checkInBody = dbCompetitions.slice(checkInStart, undoStart);
  const undoBody = dbCompetitions.slice(undoStart, creditsStart);
  assert.equal((checkInBody.match(/getDatabase\(\)/g) ?? []).length, 1);
  assert.equal((undoBody.match(/getDatabase\(\)/g) ?? []).length, 1);
  assert.match(dbCompetitions, /includeStandings: approved && \(joined \|\| isCheckInKind\(input.row\)\)/);
  assert.match(dbCompetitions, /async function withCheckInListFields/);
  assert.match(dbCompetitions, /goalHitCount/);
});

test("list payload includes crew viewerRole even when every section is empty", () => {
  assert.match(dbCompetitions, /viewerRole: crewViewerRole\(membership, input.userId\)/);
  assert.match(competitionTypes, /viewerRole\?: "owner" \| "member"/);
  assert.match(helper, /error: error\.message/);
  assert.match(helper, /code: error\.code/);
  assert.match(dbCompetitions, /async function blockedIdsForViewer\(database: Queryable/);
  assert.equal(dbCompetitions.includes("listBlockedUsersForMember("), false);
});
