// Image Docker du serveur (07/12/2026) : serveur/Dockerfile copie site/ fichier par fichier, et
// Dockerfile.dockerignore ne laisse entrer que ce qu'il nomme. Un module que build.js charge (require("./x.js")) et
// qui manquerait à l'image ferait échouer chaque publication sur un serveur installé par Docker (installer-ubuntu.sh,
// docker compose) : ce test le voit sans construire d'image.
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { RACINE_OUTIL } from "../src/config.ts";

describe("image Docker du serveur", () => {
	test("chaque module chargé par site/build.js (et la licence) est copié dans l'image et admis par le .dockerignore", () => {
		const lire = (f: string) => fs.readFileSync(path.join(RACINE_OUTIL, f), "utf8");
		const requis = (f: string) => [...lire(f).matchAll(/require\(\s*"\.\/([\w.-]+\.js)"\s*\)/g)].map(m => "site/" + m[1]);
		// Les modules des modules aussi (langue.js charge en.js).
		const modules: string[] = [], aVoir = requis("site/build.js");
		for (let m = aVoir.shift(); m; m = aVoir.shift()) if (!modules.includes(m)) { modules.push(m); aVoir.push(...requis(m)); }
		assert.ok(modules.includes("site/changements.js") && modules.includes("site/en.js") && modules.includes("site/schema-svg.js") && modules.includes("site/pages.js"), modules.join(", "));
		const docker = lire("serveur/Dockerfile"), ignore = lire("serveur/Dockerfile.dockerignore").split(/\r?\n/);
		for (const m of ["LICENSE", "site/build.js", ...modules]) {
			assert.ok(new RegExp(`^COPY ${m.replace(/[.]/g, "\\.")} ${m.replace(/[.]/g, "\\.")}$`, "m").test(docker), `Dockerfile : COPY ${m}`);
			assert.ok(ignore.includes("!" + m), `Dockerfile.dockerignore : !${m}`);
		}
	});
});
