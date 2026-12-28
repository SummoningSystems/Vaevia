// Noms anglais de la CLI (30/11/2026, cli/anglais.ts et cli/aide-en.ts) :
//   - chaque commande a un nom anglais et une aide anglaise ; chaque option d'un usage ou d'un exemple existe pour sa
//     commande ; chaque exemple commence par une commande qui existe ;
//   - la documentation publiée (méthode, raccourci Claude, README) ne cite que des commandes et options qui existent,
//     et plus aucune commande française (sauf l'ancienne phrase de branchement, citée exprès dans la méthode) ;
//   - les noms français restent acceptés (commandes, options, valeurs), « help » et « tickets close » aussi.
// Lancement : WDD_TESTS_TMP=<dossier hors dépôt> node --test "cli/test/*.test.ts"
import "./francais.ts";
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { principal, toutesCommandes } from "../outil.ts";
import { COMMANDES_EN, OPTIONS_EN, commandeInterne, optionInterne, nomAnglais } from "../anglais.ts";
import { AIDE_EN, ENTETE_AIDE_EN } from "../aide-en.ts";

const RACINE = path.resolve(import.meta.dirname, "..", "..");
const internes = toutesCommandes().map(c => c.nom);

// Commande (interne) au début de « mots » (« feedback list --status x » → « retours liste »), ou undefined.
function commandeDe(mots: string[]): { interne: string; reste: string[] } | undefined {
	for (const n of [2, 1]) {
		const i = mots.length >= n ? commandeInterne(mots.slice(0, n).join(" "), internes) : undefined;
		if (i) return { interne: i, reste: mots.slice(n) };
	}
	return undefined;
}
// Les options citées dans une ligne de commande existent pour cette commande (--json : toutes).
function optionsInconnues(interne: string, texte: string): string[] {
	const opts = toutesCommandes().find(c => c.nom === interne)!.options;
	// Ce qui suit « -- » est la commande d'un agent (vaevia watch -- claude …) : pas nos options.
	return [...texte.split(" -- ")[0].matchAll(/(?<![\w-])--([a-z][a-z-]*)/g)].map(m => m[1]).filter(o => o !== "json" && !opts[optionInterne(o)]);
}

describe("CLI : noms anglais", () => {
	test("chaque commande : un nom anglais unique et une aide anglaise ; options d'usage et d'exemple connues", () => {
		const vus = new Set<string>();
		for (const c of toutesCommandes()) {
			const en = nomAnglais(c.nom);
			assert.ok(COMMANDES_EN[c.nom], "nom anglais : " + c.nom);
			assert.ok(!vus.has(en), "nom anglais en double : " + en); vus.add(en);
			const a = AIDE_EN[c.nom];
			assert.ok(a, "aide anglaise : " + c.nom);
			assert.ok(a.usage.startsWith("vaevia " + en), c.nom + " : " + a.usage);
			assert.deepEqual(optionsInconnues(c.nom, a.usage), [], "usage de " + en);
			for (const l of a.exemple.split("\n")) {
				const mots = l.trim().split(/\s+/);
				assert.equal(mots[0], "vaevia", en + " : " + l);
				const t = commandeDe(mots.slice(1));
				assert.equal(t?.interne, c.nom, en + " : exemple « " + l + " »");
				assert.deepEqual(optionsInconnues(c.nom, l.split("   (")[0]), [], "exemple de " + en);
			}
			// Toute option de la commande a un nom anglais (le même s'il l'est déjà).
			for (const o of Object.keys(c.options)) assert.ok(OPTIONS_EN[o], `option --${o} de ${c.nom} : nom anglais`);
		}
		assert.ok(ENTETE_AIDE_EN.join(" ").includes("French command and option names"), "l'aide dit que les noms français marchent");
	});

	test("documentation publiée : commandes et options qui existent, plus de commande française", () => {
		const fichiers = ["methode/METHODE.md", "methode/METHODE.en.md", "methode/AGENTS.md", "methode/AGENTS.en.md", "methode/integrations/claude/SKILL.md", "methode/integrations/claude/SKILL.en.md", "methode/exporteurs.md", "README.md", "README.fr.md", "cli/README.md", "cli/README.en.md", "serveur/README.md", "serveur/README.en.md", "docs/ci/README.md", "docs/ci/README.en.md", "docs/acces-distant.en.md", "docs/hors-ligne.en.md"];
		const ancienne = "lance outil methode et suis le § 0";
		const francais = new RegExp(`\\boutil (${Object.keys(COMMANDES_EN).map(n => n.replace(/[-]/g, "\\-")).join("|")})(?![\\w-])`);
		for (const f of fichiers) {
			const texte = fs.readFileSync(path.join(RACINE, f), "utf8");
			for (const [i, ligne] of texte.split("\n").entries()) {
				const sans = ligne.split(ancienne).join("");
				assert.ok(!francais.test(sans), `${f}:${i + 1} : commande française « ${ligne.match(francais)?.[0]} »`);
			}
			// Code en ligne et blocs : « vaevia <commande> [options] ».
			const codes = [...texte.matchAll(/`([^`\n]+)`/g)].map(m => m[1]).concat(...[...texte.matchAll(/```[^\n]*\n([\s\S]*?)```/g)].map(m => m[1].split("\n")));
			for (const code of codes) {
				for (const m of code.matchAll(/(?:^|[\s"(])vaevia ([a-z-]+(?: [a-z-]+)?)([^#|;]*)/g)) {
					const mots = m[1].split(" ");
					const t = commandeDe(mots);
					if (!t && (mots[0] === "help" || m[1] === "tickets close")) continue;   // « tickets close » : citée parce qu'elle n'existe pas
					assert.ok(t, `${f} : commande inconnue « vaevia ${m[1]} » dans \`${code}\``);
					const ligneCmd = t.reste.join(" ") + m[2];
					assert.deepEqual(optionsInconnues(t.interne, ligneCmd), [], `${f} : options de « vaevia ${m[1]} » dans \`${code}\``);
				}
			}
		}
	});
});

describe("CLI : les noms français restent acceptés", () => {
	const lancer = async (args: string[]) => {
		const tmp = fs.mkdtempSync(path.join(process.env.WDD_TESTS_TMP || os.tmpdir(), "cli-anglais-"));
		let stdout = "", stderr = "";
		try {
			const code = await principal(args, { env: { APPDATA: tmp, LOCALAPPDATA: tmp, HOME: tmp, XDG_CONFIG_HOME: tmp, XDG_CACHE_HOME: tmp }, cwd: tmp,
				stdout: s => { stdout += s + "\n"; }, stderr: s => { stderr += s + "\n"; }, lireEntree: async () => "", question: async () => "", terminal: false });
			return { code, stdout, stderr };
		} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
	};
	test("help et aide : la même aide ; aide d'une commande par son nom français ou anglais", async () => {
		const a = await lancer(["help"]), b = await lancer(["aide"]);
		assert.equal(a.code, 0); assert.equal(a.stdout, b.stdout);
		assert.equal((await lancer(["help", "connect"])).stdout, (await lancer(["aide", "brancher"])).stdout);
		assert.match((await lancer(["help", "feedback"])).stdout, /vaevia feedback reply/);
	});
	test("même commande, mêmes options, en anglais ou en français : le même refus (pas de .outil.json)", async () => {
		for (const [en, fr] of [
			[["feedback", "list", "--status", "nouveau", "--dir", "x"], ["retours", "liste", "--statut", "nouveau", "--dossier", "x"]],
			[["tickets", "create", "--title", "T", "--criterion", "c"], ["tickets", "creer", "--titre", "T", "--critere", "c"]],
			[["publish", "--if-changed", "--no-notes"], ["publier", "--si-change", "--sans-notes"]],
		]) {
			const a = await lancer(en), b = await lancer(fr);
			assert.equal(a.code, 1, en.join(" ") + " : " + a.stderr); assert.equal(b.code, 1, fr.join(" ") + " : " + b.stderr);
			assert.match(a.stderr, /\.outil\.json introuvable/);
			assert.equal(a.stderr.split("\n")[0], b.stderr.split("\n")[0]);
		}
	});
	test("refus d'usage (2) : option inconnue nommée comme tapée ; tickets close comme tickets fermer ; exporter data", async () => {
		const r = await lancer(["feedback", "list", "--bidon"]);
		assert.equal(r.code, 2); assert.match(r.stderr, /--bidon/); assert.match(r.stderr, /help: vaevia help feedback list/);
		for (const s of ["close", "fermer"]) { const t = await lancer(["tickets", s, "T-1"]); assert.equal(t.code, 2); assert.match(t.stderr, /geste humain/); }
		assert.notEqual((await lancer(["exporter", "data"])).code, 2, "« data » : kit connu");
		assert.equal((await lancer(["exporter", "bidon"])).code, 2);
	});
});
