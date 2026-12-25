// Mise à jour de la CLI (01/12/2026) : l'état calculé d'après l'empreinte et la VERSION, le message, les refus qui ne
// demandent pas de serveur. Le parcours complet (installée, annoncée ancienne, remplacée) est dans
// serveur/test/distribution.test.ts, avec la vraie ligne d'installation.
import "./francais.ts";
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { calculerEtat, comparerNumeros, messageMiseAJour, DEPOT_OUTIL } from "../commun.ts";
import { principal } from "../outil.ts";

const A = "0123456789abcdef", B = "fedcba9876543210";

describe("CLI : mise à jour", () => {
	test("numéros de version : comparés nombre par nombre ; autre forme : null", () => {
		assert.ok(comparerNumeros("0.3.9", "0.4.0")! < 0);
		assert.ok(comparerNumeros("0.3.10", "0.3.9")! > 0);
		assert.equal(comparerNumeros("1.0", "1.0.0"), 0);
		assert.equal(comparerNumeros("inconnue", "0.4.0"), null);
		assert.equal(comparerNumeros("0.4.0-rc1", "0.4.0"), null);
	});

	test("état : l'empreinte d'abord (même VERSION, contenu différent : CLI ancienne) ; sans empreinte : la VERSION", () => {
		const e = (cv: string, ce: string, sv: string, se: string) => calculerEtat({ version: cv, empreinte: ce }, { version: sv, empreinte: se });
		assert.equal(e("0.4.0", A, "0.4.0", A), "a-jour");
		assert.equal(e("0.4.0", A, "0.4.0", B), "cli-ancienne", "la méthode a changé sans que VERSION change");
		assert.equal(e("0.3.9", A, "0.4.0", B), "cli-ancienne");
		assert.equal(e("0.5.0", A, "0.4.0", B), "serveur-ancien");
		// CLI d'un dépôt de l'outil (pas d'EMPREINTE), ou serveur ancien (pas d'en-tête X-Vaevia-Cli) : VERSION.
		assert.equal(e("0.4.0", "", "0.4.0", B), "a-jour");
		assert.equal(e("0.3.9", "", "0.4.0", B), "cli-ancienne");
		assert.equal(e("0.4.0", A, "0.3.9", ""), "serveur-ancien");
		assert.equal(e("0.4.0", A, "", ""), "inconnu");
		assert.equal(e("inconnue", "", "0.4.0", ""), "inconnu");
	});

	test("message : la commande à lancer, ou le serveur à mettre à jour ; rien si à jour", () => {
		assert.equal(messageMiseAJour("a-jour", "http://s"), null);
		assert.equal(messageMiseAJour("inconnu", "http://s"), null);
		const m = messageMiseAJour("cli-ancienne", "http://s")!;
		// Les tests tournent depuis le dépôt de l'outil : git pull ; une CLI installée : vaevia update.
		assert.match(m, DEPOT_OUTIL ? /git pull/ : /mise à jour disponible.*vaevia update.*vaevia method/);
		assert.match(messageMiseAJour("serveur-ancien", "http://s")!, /plus récente que le serveur http:\/\/s.*serveur qui est à mettre à jour/);
	});

	test("vaevia update depuis le dépôt de l'outil : refusée (git pull), rien n'est touché ; sous la veille : usage (2)", async () => {
		assert.ok(DEPOT_OUTIL, "les tests tournent depuis le dépôt de l'outil");
		const tmp = fs.mkdtempSync(path.join(process.env.WDD_TESTS_TMP || os.tmpdir(), "cli-maj-"));
		try {
			const lancer = async (args: string[], env: Record<string, string> = {}) => {
				let stdout = "", stderr = "";
				const code = await principal(args, { env: { APPDATA: tmp, LOCALAPPDATA: tmp, HOME: tmp, XDG_CONFIG_HOME: tmp, XDG_CACHE_HOME: tmp, VAEVIA_SANS_SONDE: "1", ...env }, cwd: tmp,
					stdout: s => { stdout += s + "\n"; }, stderr: s => { stderr += s + "\n"; }, lireEntree: async () => "", question: async () => "", terminal: false });
				return { code, stdout, stderr };
			};
			const r = await lancer(["update", "--server", "http://127.0.0.1:9"]);
			assert.equal(r.code, 1, r.stderr);
			assert.match(r.stderr, /dépôt de l'outil.*git pull/);
			const v = await lancer(["update"], { OUTIL_DEMANDE: "abc" });
			assert.equal(v.code, 2, v.stderr);
			assert.match(v.stderr, /veille.*choix de l'humain/);
			assert.equal((await lancer(["mettre-a-jour", "--serveur", "http://127.0.0.1:9"])).code, 1, "nom français accepté");
		} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
	});
});
