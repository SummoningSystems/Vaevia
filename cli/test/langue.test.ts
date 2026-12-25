// Langue de la CLI (25/12/2026, cli/langue.ts) : choix d'après VAEVIA_LANG puis le système ; messages, aide et méthode en
// anglais ; ce qui se lit par programme (--json) ne change pas ; le serveur reçoit la langue du poste.
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import { langueDe } from "../langue.ts";
import { RACINE, environnement, lancer } from "./aide-cli.ts";

describe("CLI : langue du poste", () => {
	test("VAEVIA_LANG d'abord ; puis LC_ALL, LC_MESSAGES, LANG hors de Windows ; C et POSIX ne disent rien", () => {
		assert.equal(langueDe({ VAEVIA_LANG: "fr", LANG: "en_US.UTF-8" }, false), "fr"); assert.equal(langueDe({ VAEVIA_LANG: "EN", LANG: "fr_FR.UTF-8" }, false), "en");
		assert.equal(langueDe({ LANG: "fr_CA.UTF-8" }, false), "fr"); assert.equal(langueDe({ LC_ALL: "en_GB", LANG: "fr_FR" }, false), "en");
		assert.equal(langueDe({ LANG: "de_DE.UTF-8" }, false), "en", "autre langue : l'anglais");
		const systeme = langueDe({}, true);
		assert.equal(langueDe({ LANG: "C.UTF-8" }, false), systeme); assert.equal(langueDe({ LANG: "fr_FR.UTF-8" }, true), systeme, "Windows : LANG vient de Git Bash");
		assert.equal(langueDe({ VAEVIA_LANG: "xx" }, true), systeme);
	});
});

describe("CLI : en anglais", () => {
	let tmp: string, env: Record<string, string>, serveur: http.Server, url: string; const recues: string[] = [];
	before(async () => {
		tmp = fs.mkdtempSync(path.join(process.env.WDD_TESTS_TMP || os.tmpdir(), "cli-langue-"));
		env = { ...environnement(tmp), VAEVIA_LANG: "en" };
		serveur = http.createServer((req, res) => { recues.push(String(req.headers["accept-language"])); res.statusCode = 401; res.setHeader("Content-Type", "application/json"); res.end('{"code":"jeton","message":"unknown token"}'); });
		await new Promise<void>(ok => serveur.listen(0, "127.0.0.1", ok)); url = "http://127.0.0.1:" + (serveur.address() as { port: number }).port;
	});
	after(async () => { serveur.closeAllConnections(); await new Promise(ok => serveur.close(ok)); fs.rmSync(tmp, { recursive: true, force: true }); });
	const FRANCAIS = /[éèêàçù]|\b(erreur|attention|le|la|les|une|des|introuvable|attendu)\b/i;

	test("erreurs, aide et langue envoyée au serveur ; les mêmes codes de sortie", async () => {
		const a = await lancer(env, ["status"], { cwd: tmp });
		assert.equal(a.code, 1); assert.match(a.stderr, /^error: \.outil\.json not found/); assert.doesNotMatch(a.stderr, FRANCAIS);
		const b = await lancer(env, ["bidon"], { cwd: tmp });
		assert.equal(b.code, 2); assert.match(b.stderr, /unknown command: bidon/);
		const h = await lancer(env, ["help"], { cwd: tmp }), f = await lancer({ ...env, VAEVIA_LANG: "fr" }, ["help"], { cwd: tmp });
		assert.match(h.stdout, /Exit codes: 0 success/); assert.match(f.stdout, /Codes de sortie : 0 succès/); assert.match(f.stdout, /exemple : vaevia /);
		fs.writeFileSync(path.join(tmp, ".outil.json"), JSON.stringify({ serveur: url, projet: "jardin" }));
		const c = await lancer({ ...env, OUTIL_JETON: "wdd_" + "a".repeat(43) }, ["status"], { cwd: tmp });
		assert.equal(c.code, 4, c.stderr); assert.match(c.stderr, /unknown token \(token invalid or revoked/); assert.ok(recues.length && recues.every(l => l === "en"), JSON.stringify(recues));
	});
});

// Documents de methode/ en deux langues : le français fait foi, l'anglais a les mêmes sections, commandes et données.
describe("méthode, AGENTS.md et raccourci : l'anglais suit le français", () => {
	const lire = (f: string) => fs.readFileSync(path.join(RACINE, "methode", f), "utf8").replace(/\r\n/g, "\n");
	const compte = (t: string, re: RegExp) => { const r: Record<string, number> = {}; for (const m of t.matchAll(re)) r[m[1]] = (r[m[1]] || 0) + 1; return r; };
	for (const [fr, en] of [["METHODE.md", "METHODE.en.md"], ["AGENTS.md", "AGENTS.en.md"], ["integrations/claude/SKILL.md", "integrations/claude/SKILL.en.md"]]) {
		test(en, () => {
			const a = lire(fr), b = lire(en);
			// Titres : même nombre, mêmes niveaux, mêmes numéros.
			const titres = (t: string) => [...t.matchAll(/^(#{1,4}) (?:(\d+(?:\.\d+)?)\.? )?/gm)].map(m => m[1] + " " + (m[2] || ""));
			assert.deepEqual(titres(b), titres(a));
			// Étapes numérotées, puces et lignes de tableau : autant de part et d'autre.
			const formes = (t: string) => ({ etapes: t.match(/^ *\d+\. /gm)?.length ?? 0, tableaux: t.match(/^\|/gm)?.length ?? 0, blocs: t.match(/^ *```/gm)?.length ?? 0 });
			assert.deepEqual(formes(b), formes(a));
			// Commandes citées : les mêmes.
			const commandes = (t: string) => Object.keys(compte(t, /`vaevia ([a-z-]+(?: (?:list|show|reply|send|create|take|release|review|commit|criterion))?)/g)).sort();
			assert.deepEqual(commandes(b), commandes(a));
			// Données : statuts, variables et clés, écrits tels quels.
			for (const mot of ["nouveau", "a-faire", "en-revue", "`refuse`", "OUTIL_DEMANDE", "publier.exporteur", ".outil.json", "vaevia update"])
				{ const re = new RegExp("(?<![\\w-])" + mot.replace(/\./g, "\\.") + "(?![\\wéè-])"); assert.equal(re.test(b), re.test(a), mot); }
		});
	}
	test("vaevia method : dans la langue du poste ; --path donne le fichier affiché", async () => {
		const tmp = fs.mkdtempSync(path.join(process.env.WDD_TESTS_TMP || os.tmpdir(), "cli-methode-")), env = environnement(tmp);
		try {
			for (const [l, f, debut] of [["en", "METHODE.en.md", "# Method: "], ["fr", "METHODE.md", "# Méthode : "]]) {
				const r = await lancer({ ...env, VAEVIA_LANG: l }, ["method", "--json"], { cwd: tmp });
				assert.equal(r.json.chemin, path.join(RACINE, "methode", f)); assert.ok(r.json.texte.startsWith(debut));
			}
		} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
	});
});
