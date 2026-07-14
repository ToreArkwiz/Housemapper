/**
 * Rebuilds public/kommuner.geojson from the upstream municipality boundaries.
 *
 * Source: https://github.com/robhop/fylker-og-kommuner (Kommuner-M.geojson,
 * simplified Kartverket data, 2024+ municipality structure, 357 municipalities).
 *
 * Requires network access and npx. Run: npm run prepare-geojson
 */
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SRC =
  "https://raw.githubusercontent.com/robhop/fylker-og-kommuner/main/Kommuner-M.geojson";

const dir = mkdtempSync(join(tmpdir(), "kommuner-"));
try {
  const src = join(dir, "kommuner-src.geojson");
  execSync(`curl -sSL -o ${src} ${SRC}`, { stdio: "inherit" });
  execSync(
    `npx -y mapshaper ${src} -simplify 35% keep-shapes ` +
      `-filter-fields kommunenummer,name ` +
      `-o precision=0.00001 format=geojson public/kommuner.geojson`,
    { stdio: "inherit" }
  );
  console.log("Wrote public/kommuner.geojson");
} finally {
  rmSync(dir, { recursive: true, force: true });
}
