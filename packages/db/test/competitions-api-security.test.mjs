import { test } from "node:test";

import { assertLocalDatabaseUrl } from "./local-database-guard.mjs";

const sourceUrl = process.env.DATABASE_URL
  ?? "postgresql://postgres:postgres@127.0.0.1:5432/postgres";

assertLocalDatabaseUrl(sourceUrl);

test.skip("competition API security is reserved for PR2", () => {
  throw new Error("unreachable until PR2 unskips this file");
});
