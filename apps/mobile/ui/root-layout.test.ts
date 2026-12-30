import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { test } from "node:test";

/* eslint-disable @typescript-eslint/no-floating-promises */

const require = createRequire(import.meta.url);

const brandFonts = [
  { pkg: "@expo-google-fonts/barlow", subpath: "400Regular", file: "Barlow_400Regular.ttf" },
  { pkg: "@expo-google-fonts/barlow", subpath: "500Medium", file: "Barlow_500Medium.ttf" },
  { pkg: "@expo-google-fonts/barlow", subpath: "600SemiBold", file: "Barlow_600SemiBold.ttf" },
  { pkg: "@expo-google-fonts/barlow", subpath: "700Bold", file: "Barlow_700Bold.ttf" },
  { pkg: "@expo-google-fonts/barlow-condensed", subpath: "700Bold", file: "BarlowCondensed_700Bold.ttf" },
] as const;

function source(relativePath: string) {
  return readFileSync(new URL(relativePath, import.meta.url), "utf8");
}

test("Sideline font files exist at the exact case Metro and iOS will load", () => {
  for (const font of brandFonts) {
    const pkgRoot = dirname(require.resolve(`${font.pkg}/package.json`));
    const dir = join(pkgRoot, font.subpath);
    const listed = readdirSync(dir);
    assert.equal(listed.includes(font.file), true, `${font.pkg}/${font.subpath} has ${listed.join(", ")}`);
    const filePath = join(dir, font.file);
    assert.equal(existsSync(filePath), true, filePath);
    const index = readFileSync(join(dir, "index.js"), "utf8");
    assert.match(index, new RegExp(`require\\('\\./${font.file}'\\)`));
  }
});

test("the error boundary wraps the font gate and hides splash when a render throws", () => {
  const layout = source("../app/_layout.tsx");
  const boundary = source("./root-error-boundary.tsx");
  const fontGate = layout.slice(layout.indexOf("function FontGate"), layout.indexOf("function RootStack"));
  assert.match(layout, /<RootErrorBoundary>[\s\S]*<FontGate>/);
  assert.match(fontGate, /useFonts\(brandFonts\)/);
  assert.match(fontGate, /shouldRevealApp/);
  assert.match(fontGate, /latchAppRevealed/);
  assert.match(fontGate, /noteRootLayoutMount/);
  assert.match(fontGate, /hideSplash\(\)/);
  assert.match(fontGate, /if \(!showApp\) return null;/);
  assert.match(boundary, /hideSplash\(\)/);
  assert.match(boundary, /componentDidCatch/);
  assert.match(boundary, /Something went wrong/);
});
