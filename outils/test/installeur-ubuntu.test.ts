// Installeur Ubuntu (installer-ubuntu.sh, à la racine) : ce qui se vérifie sans Docker ni apt, sur tout poste qui a bash
// (Git Bash sous Windows). Le parcours complet (apt, image, Caddy interne, mode http, arrêt, relance) a été rejoué le
// 27/11/2026 dans une Ubuntu 24.04 branchée sur le Docker du poste : voir docs/acces-distant.md, « Ce qui est vérifié ».
//   - syntaxe ; fins de ligne LF (bash lit mal un CR) ; bit exécutable dans Git ;
//   - --help et --aide (0), option inconnue, --port et --mode invalides (2), sans rien écrire (pas de .env créé).
// Lancement : WDD_TESTS_TMP=<dossier hors dépôt> node --test "outils/test/*.test.ts"
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";

const RACINE = path.resolve(import.meta.dirname, "..", "..");
const SCRIPT = path.join(RACINE, "installer-ubuntu.sh");

// bash : celui de Git sous Windows (jamais celui de System32, qui est WSL), sinon celui du PATH.
function trouverBash(): string | null {
	if (process.platform !== "win32") return "bash";
	const w = spawnSync("where", ["git"], { encoding: "utf8", windowsHide: true });
	for (const git of (w.stdout || "").split(/\r?\n/).filter(Boolean)) {
		for (const rel of [["..", "bin", "bash.exe"], ["..", "usr", "bin", "bash.exe"], ["..", "..", "bin", "bash.exe"]]) {
			const b = path.resolve(path.dirname(git), ...rel);
			if (fs.existsSync(b)) return b;
		}
	}
	return null;
}
const BASH = trouverBash();

describe("installeur Ubuntu : installer-ubuntu.sh", { skip: BASH ? false : "bash introuvable (Git Bash)" }, () => {
	// Lancé sur une copie, dans un dossier temporaire : aucun cas ci-dessous ne doit écrire .env (refus avant les réglages).
	const lancer = (args: string[]) => {
		const tmp = fs.mkdtempSync(path.join(process.env.WDD_TESTS_TMP || os.tmpdir(), "ubuntu-"));
		try {
			for (const f of ["installer-ubuntu.sh", "docker-compose.yml", ".env.exemple"]) fs.copyFileSync(path.join(RACINE, f), path.join(tmp, f));
			const r = spawnSync(BASH!, ["installer-ubuntu.sh", ...args], { cwd: tmp, encoding: "utf8", windowsHide: true, timeout: 30000 });
			return { ...r, env: fs.existsSync(path.join(tmp, ".env")) };
		} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
	};

	test("syntaxe (bash -n), fins de ligne LF, bit exécutable dans Git", () => {
		const n = spawnSync(BASH!, ["-n", SCRIPT], { encoding: "utf8", windowsHide: true });
		assert.equal(n.status, 0, n.stderr);
		assert.ok(!fs.readFileSync(SCRIPT, "utf8").includes("\r"), "aucun CR");
		const g = spawnSync("git", ["ls-files", "-s", "installer-ubuntu.sh"], { cwd: RACINE, encoding: "utf8", windowsHide: true });
		if (g.status === 0 && g.stdout.trim()) assert.match(g.stdout, /^100755 /, "mode 100755");
	});

	test("--help (et --aide, ancien nom) : 0, les trois modes et les commandes, en anglais", () => {
		for (const o of ["--help", "--aide"]) {
			const r = lancer([o]);
			assert.equal(r.status, 0, r.stderr);
			for (const m of ["internal", "internet", "http", "--update", "--reconnect", "--pages-domain", "--yes", "Internet is needed", "French option names"]) assert.ok(r.stdout.includes(m), o + " : " + m);
			assert.ok(!r.stdout.includes("set -euo"), "l'aide s'arrête avant le code");
		}
	});

	test("usage (2) sans rien écrire : option inconnue, --port, --mode", () => {
		for (const [args, motif] of [
			[["--truc"], /unknown option: --truc/],
			[["--port", "0"], /--port: a number/],
			[["--port", "abc"], /--port: a number/],
			[["--mode", "nuage"], /--mode: internal, internet or http/],
			[["--mode"], /--mode needs a value/],
			[["--domain"], /--domain needs a value/],
			[["--domaine"], /--domaine needs a value/],
		] as [string[], RegExp][]) {
			const r = lancer(args);
			assert.equal(r.status, 2, args.join(" ") + " : " + r.stderr);
			assert.match(r.stderr, motif);
			assert.equal(r.env, false, args.join(" ") + " : .env écrit");
		}
	});

	// L'IP de la machine a changé (25/12/2026) : adresse_http() seule, avec un faux « hostname », sans Docker ni apt.
	test("mode http : une IP que la machine n'a plus est remplacée dans .env ; un nom, une IP encore là ou un autre mode ne bougent pas", () => {
		const src = fs.readFileSync(SCRIPT, "utf8");
		const bloc = (n: string) => { const m = new RegExp("^" + n + "\\(\\) \\{.*?^\\}$", "ms").exec(src); assert.ok(m, n); return m[0]; };
		const ligne = (n: string) => src.split("\n").find(l => l.startsWith(n + "() {"))!;
		const essai = (env: string) => {
			const tmp = fs.mkdtempSync(path.join(process.env.WDD_TESTS_TMP || os.tmpdir(), "ubuntu-ip-"));
			try {
				fs.writeFileSync(path.join(tmp, ".env"), env);
				fs.writeFileSync(path.join(tmp, "e.sh"), ["set -euo pipefail", "OUI=1", "hostname() { echo '192.0.2.77 172.17.0.1 '; }", ligne("info"), ligne("lire_env"), bloc("poser_env"), bloc("demander"), bloc("adresse_http"), "adresse_http", ""].join("\n"));
				const r = spawnSync(BASH!, ["e.sh"], { cwd: tmp, encoding: "utf8", windowsHide: true, timeout: 30000 });
				assert.equal(r.status, 0, r.stderr);
				return { env: fs.readFileSync(path.join(tmp, ".env"), "utf8"), sortie: r.stdout };
			} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
		};
		const r = essai("VAEVIA_MODE=http\nWDD_URL=http://192.0.2.10:8081\nAUTRE=x\n");
		assert.equal(r.env, "VAEVIA_MODE=http\nWDD_URL=http://192.0.2.77:8081\nAUTRE=x\n");
		assert.match(r.sortie, /192\.0\.2\.10 is no longer an address[\s\S]*address changed/);
		for (const env of ["VAEVIA_MODE=http\nWDD_URL=http://vaevia.lan:8080\n", "VAEVIA_MODE=http\nWDD_URL=http://172.17.0.1:8080\n", "VAEVIA_MODE=http\nWDD_URL=http://127.0.0.1:8080\n", "VAEVIA_MODE=interne\nWDD_URL=http://192.0.2.10:8080\n"]) {
			const x = essai(env);
			assert.equal(x.env, env); assert.equal(x.sortie, "");
		}
	});
});
