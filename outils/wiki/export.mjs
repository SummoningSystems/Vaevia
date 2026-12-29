// Exporteur du Wiki de Vaevia, sur son propre code : écrit data.json (METHODE § 4). Tout est lu dans l'outil lui-même :
// commandes demandées à la CLI, tables ouvertes dans une base neuve, réglages et droits obtenus en appelant les vraies
// fonctions, fichiers et imports lus dans les sources. Les explications sont ailleurs : docs/wiki/*.md.
//   node outils/wiki/export.mjs --out=<data.json>
// VAEVIA_LANG=en : les mêmes données, libellés en anglais (la démo du dépôt, demo.mjs). Les commentaires du code sont en
// français : ce qui en est tiré (en-têtes des fichiers, sens des réglages) n'est alors pas repris.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const racine = path.resolve(import.meta.dirname, "..", "..");
const sortie = (process.argv.find(a => a.startsWith("--out=")) || "").slice(6);
if (!sortie) { console.error("--out=<data.json> attendu"); process.exit(2); }
const en = /^en\b/i.test(process.env.VAEVIA_LANG || ""), L = (fr, anglais) => en ? anglais : fr;
const lire = f => fs.readFileSync(path.join(racine, f), "utf8").replace(/\r\n/g, "\n");
const court = (s, n) => s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…";

// --- Commandes : celles que la CLI annonce, avec ses propres textes ------------------------------------------------------
const aide = JSON.parse(execFileSync(process.execPath, [path.join(racine, "cli", "outil.ts"), "aide", "--json"], { encoding: "utf8", env: { ...process.env, VAEVIA_LANG: en ? "en" : "fr" }, maxBuffer: 8 * 1024 * 1024 }));
const FAMILLES = [["installer", L("Installer et brancher", "Install and connect"), /^(login|connect|install|status|update|method|help)$/], ["retours", L("Lire et répondre", "Read and reply"), /^(feedback|progress|capture|requests|question)/], ["tickets", "Tickets", /^tickets?\b/], ["publier", L("Publier le Wiki", "Publish the Wiki"), /^(publish|preview|pages|export|exporter|notes|executable|artifact)/], ["divers", L("Autres", "Other"), /./]];
const commandes = FAMILLES.map(([id, title]) => ({ id, title, items: [] }));
for (const c of aide.commandes) {
	const f = FAMILLES.findIndex(([, , r]) => r.test(c.commande));
	commandes[f].items.push({ id: c.commande.replace(/\s+/g, "-"), kind: "commande", name: `vaevia ${c.commande}`, subtitle: c.role, fields: [[L("Usage", "Usage"), c.usage]], text: c.detail || "", ...(c.exemple ? { list: c.exemple.split("\n").map(x => x.trim()).filter(Boolean) } : {}) });
}

// --- Fichiers du code : en-tête et imports relatifs ------------------------------------------------------------------------
const PARTIES = [["serveur", L("Serveur", "Server"), "serveur/src", /\.ts$/], ["cli", "CLI", "cli", /\.ts$/], ["wiki", L("Gabarit du Wiki", "Wiki template"), "site", /\.js$/]];
const TRADUCTIONS = /^(en|aide-en|langue|anglais)\./;
const fichiers = new Map();
for (const [partie, , dossier, ext] of PARTIES) for (const f of fs.readdirSync(path.join(racine, dossier)).filter(f => ext.test(f) && !TRADUCTIONS.test(f)).sort()) {
	const t = lire(`${dossier}/${f}`), tete = [];
	for (const l of t.split("\n")) { const m = l.match(/^\/\/\s?(.*)$/); if (!m) { if (tete.length || !/^(#!|["']use strict)/.test(l)) break; continue; } tete.push(m[1]); }
	const vers = [...t.matchAll(/(?:from|import\(|require\(|site\()\s*["'](\.{1,2}\/[^"']+)["']/g)].map(m => path.posix.join(dossier, m[1])).filter(x => !TRADUCTIONS.test(path.posix.basename(x)));
	fichiers.set(`${dossier}/${f}`, { partie, nom: f, lignes: t.split("\n").length, tete: tete.join("\n").trim(), vers: [...new Set(vers)] });
}
const COL = L(["Lignes", "Utilise", "Utilisé par"], ["Lines", "Uses", "Used by"]), AUCUN = L("aucun autre fichier", "no other file");
const ref = f => f.replace(/\.(ts|js)$/, "");
const utilisePar = f => [...fichiers].filter(([, x]) => x.vers.includes(f)).map(([g]) => g);
const modules = PARTIES.map(([id, title]) => ({ id, title, items: [...fichiers].filter(([, x]) => x.partie === id).map(([f, x]) => {
	const premiere = x.tete.replace(/\n/g, " ").split(/(?<=[.:])\s/)[0], par = utilisePar(f);
	return { id: ref(f), kind: "module", name: x.nom, ...(premiere && !en ? { subtitle: court(premiere, 180) } : {}),
		fields: [[COL[0], x.lignes], [COL[1], x.vers.length ? x.vers.map(v => path.posix.basename(v)) : AUCUN], [COL[2], par.length ? par.map(v => path.posix.basename(v)) : AUCUN]] };
}) }));
// Un schéma par partie : les fichiers et leurs imports.
const schemas = PARTIES.map(([id, title, dossier]) => {
	const l = [...fichiers].filter(([, x]) => x.partie === id), ids = new Set(l.map(([f]) => f)), liens = l.flatMap(([f, x]) => x.vers.filter(v => ids.has(v)).map(v => ({ de: ref(f), vers: ref(v) }))), relies = new Set(liens.flatMap(x => [x.de, x.vers]));
	return { id: `imports-${id}`, kind: "schema", name: L(`${title} : qui importe qui`, `${title}: who imports whom`), subtitle: L(`${l.length} fichiers de ${dossier}/, ${liens.length} imports`, `${l.length} files of ${dossier}/, ${liens.length} imports`), schema: { noeuds: l.filter(([f]) => relies.has(ref(f))).map(([f, x]) => ({ id: ref(f), label: x.nom, note: `${x.lignes} ${L("lignes", "lines")}` })), liens } };
});

// --- Tables et droits : le vrai code, sur une base vide --------------------------------------------------------------------
const tmp = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), "vaevia-wiki-")); // nom long : le court (8.3) ne serait pas reconnu dans les valeurs
let tables, reglages, roles;
try {
	const { Base } = await import("../../serveur/src/base.ts");
	const base = new Base(tmp);
	const noms = base.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(x => x.name);
	tables = noms.map(n => ({ id: n, kind: "table", name: n, table: { head: L(["Colonne", "Type", "Obligatoire", "Clé"], ["Column", "Type", "Required", "Key"]), rows: base.db.prepare(`PRAGMA table_info("${n}")`).all().map(c => [c.name, c.type || "—", !!c.notnull, !!c.pk]) } }));
	base.db.close();

	// Réglages : les variables nommées dans config.ts, avec la valeur que lireConfig rend quand rien n'est posé.
	const { lireConfig } = await import("../../serveur/src/config.ts");
	const c = lireConfig({ WDD_DONNEES: tmp }), montrer = v => typeof v === "boolean" ? (v ? "1" : L("non posé", "not set")) : v === "" ? L("vide", "empty") : String(v).startsWith(tmp) ? "<WDD_DONNEES>" + String(v).slice(tmp.length) : path.isAbsolute(String(v)) ? path.relative(racine, String(v)).split(path.sep).join("/").replace(/^(\.\.|[A-Za-z]:|\/).*/, L("un dossier de la machine", "a folder of the machine")) : v;
	reglages = [...lire("serveur/src/config.ts").matchAll(/^\t(\w+): [^;]+;[ \t]*\/\/ (WDD_\w+)(?:=1)?[ \t]*(?:\(([^)]*)\))?[ \t]*:?[ \t]*(.*)$/gm)].map(([, cle, nom, paren, texte]) => ({ id: nom, kind: "reglage", name: nom, ...(en ? {} : { subtitle: court([texte, paren].filter(Boolean).join(" · "), 220) }), fields: [[L("Sans réglage", "When not set"), nom === "WDD_DONNEES" ? L("obligatoire", "required") : montrer(c[cle])]] }));

	// Droits sur un retour : demandés aux fonctions qui décident, pas recopiés.
	(await import("../../serveur/src/langue.ts")).reglerLangue(en ? "en" : "fr");
	const { droitCreer, droitModifier, droitSupprimer } = await import("../../serveur/src/retours.ts");
	const sien = r => ({ by: r === "agent" ? "agent:x" : "moi", text: "t", status: "nouveau" }), autre = { by: "lui", text: "t", status: "nouveau" };
	const ROLES = [["lecteur", L("Lit le Wiki.", "Reader: reads the Wiki.")], ["testeur", L("Personne extérieure, limitée à des onglets et à une durée.", "Tester: an outside person, limited to some tabs and to a period.")], ["contributeur", L("Membre de l'équipe.", "Contributor: a member of the team.")], ["mainteneur", L("Membre qui gère le projet.", "Maintainer: a member who manages the project.")], ["admin", L("Gère le serveur et tous les projets.", "Manages the server and every project.")], ["agent", L("Jeton d'un agent de code.", "The token of a coding agent.")]];
	roles = ROLES.map(([role, quoi]) => {
		const a = { id: "moi", nom: "x", role, email: "", agent: role === "agent" }, si = r => r === null ? L("oui", "yes") : L(`non : ${r}`, `no: ${r}`);
		return { id: role, kind: "role", name: role, subtitle: quoi, fields: [[L("Créer un retour", "Create feedback"), si(droitCreer(a))], [L("Corriger le texte du sien", "Correct the text of their own"), si(droitModifier(a, sien(role), { text: "u", updated: "" }))], [L("Compléter celui d'un autre", "Add to someone else's"), si(droitModifier(a, autre, { text: "t, plus", status: "nouveau", updated: "" }))], [L("Répondre et changer le statut", "Reply and change the status"), si(droitModifier(a, autre, { status: "fait", reply: "r", replied: "", updated: "" }))], [L("Supprimer celui d'un autre", "Delete someone else's"), si(droitSupprimer(a, autre))]] };
	});
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }

const data = {
	title: "Vaevia", subtitle: `${L("Comment l'outil est fait", "How the tool is made")} · version ${lire("VERSION").trim()}`,
	intro: L("Le Wiki de Vaevia, produit par Vaevia sur son propre code. « Comprendre » est rédigé par l'agent à partir du code, chaque passage avec sa source ; les autres onglets sont lus dans l'outil à chaque publication.", "The Wiki of Vaevia, produced by Vaevia from its own code. “Understand” is written by the agent from the code, each passage with its source; the other tabs are read from the tool each time it is published."),
	generated: new Date().toISOString(),
	kinds: L({ commande: "Commande", module: "Fichier", schema: "Schéma", table: "Table", reglage: "Réglage", role: "Rôle" }, { commande: "Command", module: "File", schema: "Diagram", table: "Table", reglage: "Setting", role: "Role" }),
	ui: { ...(en ? { lang: "en" } : {}), fb: { cats: L([["bug", "Bug"], ["manque", "Il manque"], ["texte", "Texte"], ["idee", "Idée"], ["autre", "Autre"]], [["bug", "Bug"], ["manque", "Missing"], ["texte", "Text"], ["idee", "Idea"], ["autre", "Other"]]) } },
	tabs: [
		{ id: "commandes", label: L("Commandes", "Commands"), intro: L("Ce que « vaevia help --json » annonce.", "What “vaevia help --json” announces."), sections: commandes.filter(s => s.items.length) },
		{ id: "roles", label: L("Rôles", "Roles"), intro: L("Réponses des fonctions droitCreer, droitModifier et droitSupprimer, appelées pour chaque rôle.", "Answers of the functions droitCreer, droitModifier and droitSupprimer, called for each role."), sections: [{ id: "retours", title: L("Droits sur un retour", "Rights on a feedback item"), items: roles }] },
		{ id: "reglages", label: L("Réglages", "Settings"), intro: L("Variables lues par serveur/src/config.ts, et ce qu'elles valent quand rien n'est posé.", "Variables read by serveur/src/config.ts, and their value when nothing is set."), sections: [{ id: "variables", title: L("Variables d'environnement du serveur", "Environment variables of the server"), items: reglages }] },
		{ id: "tables", label: L("Base", "Database"), intro: L("Tables d'une base neuve, telles que SQLite les décrit.", "Tables of a new database, as SQLite describes them."), sections: [{ id: "sqlite", title: "outil.sqlite", items: tables }] },
		{ id: "schemas", label: L("Schémas", "Diagrams"), galerie: true, sections: [{ id: "imports", title: L("Imports entre fichiers", "Imports between files"), items: schemas }] },
		{ id: "modules", label: L("Fichiers", "Files"), intro: L("Fichiers du code (hors traductions), avec la première phrase de leur en-tête.", "Files of the code (translations aside)."), columns: COL, sections: modules },
	],
};
fs.mkdirSync(path.dirname(path.resolve(sortie)), { recursive: true });
fs.writeFileSync(sortie, JSON.stringify(data, null, 1) + "\n");
console.log(`${data.tabs.map(t => `${t.label} ${t.sections.reduce((n, s) => n + s.items.length, 0)}`).join(", ")} -> ${sortie}`);
