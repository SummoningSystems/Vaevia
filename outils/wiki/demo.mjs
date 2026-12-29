// Page de démonstration du dépôt : le Wiki de Vaevia, en anglais, en un seul fichier HTML à ouvrir dans un navigateur.
//   node outils/wiki/demo.mjs [--check]
// 1. Recopie dans docs/wiki/en/ les citations et le sceau de docs/wiki/ : seules les pages françaises sont relues contre
//    le code, la traduction les suit. Même page, mêmes citations dans le même ordre, sinon erreur.
// 2. Construit docs/demo/wiki.html, comme « vaevia publish » puis le serveur. --check : l'étape 1 seule, sans rien écrire
//    (sortie 1 si une traduction manque ou n'est pas à jour).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { attacherPages, lireConfigPages } from "../../cli/pages.ts";

const racine = path.resolve(import.meta.dirname, "..", ".."), fr = path.join(racine, "docs", "wiki"), en = path.join(fr, "en"), controle = process.argv.includes("--check");
const lire = f => fs.existsSync(f) ? fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n") : "", CITATION = /\^\[(?:[^[\]]|\[[^[\]]*\])*\]/g, ecarts = [];
const poser = (f, t) => { if (lire(f) === t) return; if (controle) ecarts.push(`${path.basename(f)} : pas à jour (node outils/wiki/demo.mjs)`); else fs.writeFileSync(f, t); };
const pages = d => fs.readdirSync(d).filter(f => f.endsWith(".md") && f !== "README.md").sort();
for (const f of new Set([...pages(fr), ...pages(en)])) {
	const l = lire(path.join(fr, f)).match(CITATION) || [], t = lire(path.join(en, f)), n = (t.match(CITATION) || []).length;
	if (!l.length || !t || n !== l.length) { ecarts.push(`${f} : ${l.length} citation(s) en français, ${n} en anglais`); continue; }
	let i = 0; poser(path.join(en, f), t.replace(CITATION, () => l[i++]));
}
// Sans le commit : le dépôt public n'a pas les mêmes commits que celui où les pages sont relues.
poser(path.join(en, ".sources.json"), lire(path.join(fr, ".sources.json")).replace(/^\s*"commit": "[0-9a-f]+",\n/gm, ""));
if (ecarts.length) { console.error("Traduction du Wiki :\n  " + ecarts.join("\n  ")); process.exit(1); }
if (controle) process.exit(0);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vaevia-demo-")), env = { ...process.env, VAEVIA_LANG: "en" };
try {
	const data = path.join(tmp, "data.json"), page = path.join(tmp, "page.html"), sortie = path.join(racine, "docs", "demo", "wiki.html");
	execFileSync(process.execPath, [path.join(racine, "outils", "wiki", "export.mjs"), `--out=${data}`], { env, stdio: "inherit" });
	const o = JSON.parse(fs.readFileSync(data, "utf8"));
	const hors = "This is a demo page: feedback is turned off. On your own server, this button opens the feedback form.";
	Object.assign(o.ui.fb, { offline: "This is a demo page: feedback is turned off. On your own server, each pencil and each “Feedback” button opens a form.", offlineForm: hors, unavailable: hors });
	attacherPages({ env, stderr: m => console.error(m), stdout() { } }, racine, lireConfigPages(".outil.json", { dossier: "docs/wiki/en", titre: "Understand", source_url: "https://github.com/SummoningSystems/Vaevia/blob/main/{chemin}#L{debut}-L{fin}" }), o);
	fs.writeFileSync(data, JSON.stringify(o));
	execFileSync(process.execPath, [path.join(racine, "site", "build.js"), data, page, "--stockage=artifact", "--no-notes"], { env, stdio: "inherit" });
	const corps = fs.readFileSync(page, "utf8").replace("<title>Vaevia</title>", "<title>The Wiki of Vaevia (demo)</title>");
	fs.mkdirSync(path.dirname(sortie), { recursive: true });
	fs.writeFileSync(sortie, `<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">\n${corps.replace("</style>", "</style></head><body>")}\n</body></html>\n`);
	console.log(`docs/demo/wiki.html (${Math.round(fs.statSync(sortie).size / 1024)} Ko)`);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
