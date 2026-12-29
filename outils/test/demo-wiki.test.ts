// La démo du dépôt (docs/demo/wiki.html) : la traduction anglaise du Wiki suit la version française, citation par citation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";

test("docs/wiki/en : mêmes pages, mêmes citations et même sceau que docs/wiki", () => {
	const r = spawnSync(process.execPath, [path.join(import.meta.dirname, "..", "wiki", "demo.mjs"), "--check"], { encoding: "utf8" });
	assert.equal(r.status, 0, r.stdout + r.stderr);
});
