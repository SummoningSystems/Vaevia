#!/usr/bin/env node
// Site de retours : assemble la page à partir des données exportées par le projet et des notes datées, du module
// retours et de l'adaptateur de stockage choisi. La page reste UN fichier HTML autonome (contrat Artifact).
//
//   node build.js <data.json> <page.html> [notes.json ...] [--template <gabarit.html>] [--stockage=<nom>] [--notes-dir <dossier>] [--no-notes] [--precedent <data.json>] [--check]
//
// - <data.json> : produit par l'exporteur du projet (schéma : SCHEMA.md à côté de ce script).
// - <page.html> : la page à publier (hors dépôt de préférence).
// - notes : fichiers donnés après la page, sinon tous les notes_*.json de --notes-dir (le dossier notes/ du dépôt de
//   design du projet, voir docs/architecture.md § 4). Sans l'un ni l'autre, aucune note (avec un avertissement) :
//   ce dossier-ci sert à tous les projets, des notes déposées ici fuiraient dans chacun. Toujours triées de la plus
//   récente à la plus ancienne (champ « date », puis nom de fichier), quel que soit l'ordre de la ligne de commande.
// - gabarit : --template, sinon gabarit/template.html à côté de ce script. Il porte quatre repères, chacun une seule
//   fois : RETOURS_CSS (styles du module), RETOURS (module), STOCKAGE (adaptateur) et DATA (données).
// - --stockage=<nom> (ou --stockage <nom>) : adaptateur retours/stockage-<nom>.js ; « artifact » par défaut
//   (base d'un Artifact claude.ai). Contrat des adaptateurs : retours/CONTRAT.md.
// - --precedent <data.json> : données du build précédent (le serveur passe celles du build n-1). La page montre alors
//   ce qui a changé (onglet « Changements », badges « modifié » / « nouveau ») : diff calculé, jamais écrit à la main.
// - --check : valide sans écrire la page.
// Aucune dépendance : Node 18 ou plus.
"use strict";
const fs = require("fs");
const path = require("path");
// Règles des notes datées, partagées avec le serveur et la CLI (une seule copie : valider-notes.js).
const { slug, isStr, isId, show, FICHIER_NOTES, trierSeries, validerNotes, totalNotes, ancresNotes } = require("./valider-notes.js");
// Ce qui a changé depuis le build précédent (--precedent), partagé avec le serveur (refs disparues).
const { calculerChangements } = require("./changements.js");
const { validerSchema, imageSchema } = require("./schema-svg.js");
// Pages rédigées (onglet « pages: true ») : lecture et contrôles, puis mise en page.
const { lirePage, examiner, indexSujets } = require("./pages.js");
const { rendrePage } = require("./pages-rendu.js");
// Messages en français, ou en anglais (VAEVIA_LANG=en, que passe le serveur). Le début « attention : » reste : le serveur le lit.
const { tr } = require("./langue.js");

const args = process.argv.slice(2);
const opt = { template: "", stockage: "artifact", notesDir: "", noNotes: false, check: false, precedent: "" };
const pos = [];
for (let i = 0; i < args.length; i++) {
	const a = args[i];
	if (a === "--template") opt.template = args[++i] || "";
	else if (a === "--stockage") opt.stockage = args[++i] || "";
	else if (a.startsWith("--stockage=")) opt.stockage = a.slice("--stockage=".length);
	else if (a === "--notes-dir") opt.notesDir = args[++i] || "";
	else if (a === "--no-notes") opt.noNotes = true;
	else if (a === "--precedent") opt.precedent = args[++i] || "";
	else if (a === "--check") opt.check = true;
	else if (a === "-h" || a === "--help") { usage(0); }
	else if (a.startsWith("--")) { console.error(tr("option inconnue : ") + a); usage(1); }
	else pos.push(a);
}
const [dataPath, outPath, ...notesArgs] = pos;
if (!dataPath || (!outPath && !opt.check)) usage(1);

function usage(code) {
	console.error(tr("usage : node build.js <data.json> <page.html> [notes.json ...] [--template <gabarit.html>] [--stockage=<nom>] [--notes-dir <dossier>] [--no-notes] [--precedent <data.json>] [--check]"));
	process.exit(code);
}

const errors = [], warnings = [];
// Un message tient sur une ligne : une fin de ligne venue des données (valeur, libellé, id, sorte) forgerait sinon une
// ligne « attention : … » que le serveur rend à l'agent comme un avertissement (serveur/src/builds.ts, lireSortieBuild).
const uneLigne = m => String(m).replace(/\s*[\r\n]+\s*/g, " ");
const err = m => errors.push(uneLigne(m)), warn = m => warnings.push(uneLigne(m));
const readJson = p => { try { return JSON.parse(fs.readFileSync(p, "utf8").replace(/^﻿/, "")); } catch (e) { console.error(tr`lecture impossible de ${p} : ${e.message}`); process.exit(1); } };
// slug (même fonction que le gabarit), isStr, isId et show viennent de valider-notes.js.
// Valeur affichable : texte, nombre fini ou booléen (Oui / Non). Un objet, null ou NaN trahit une donnée mal lue.
const okScalar = x => typeof x === "string" || typeof x === "boolean" || (typeof x === "number" && Number.isFinite(x));
// Noms d'ancre réservés par claude.ai, et onglets ajoutés par le gabarit pour les notes.
const RESERVED = new Set(["settings", "sidebar", "customize", "upgrade", "downloads", "nouveautes", "mesures", "a-valider", "changements"]);
// Sortes de retour réservées au gabarit (notes datées et remarque générale sur un onglet).
const RESERVED_KINDS = new Set(["nouveaute", "mesure", "validation", "general"]);
const TONES = new Set(["", "accent", "good", "warn", "bad", "muted"]);
// Étape 3.9, L4 : statut et origine d'un élément (architecture § 2), comme l'en-tête des pages Markdown.
const STATUTS_EL = new Set(["idee", "specifie", "en-cours", "implemente", "ecart"]);
const ORIGINES_EL = new Set(["equipe", "deduit", "atelier", "agent"]);

// --- Dossier des notes -----------------------------------------------------------------------------------
// Le dossier de ce script est celui de l'outil, partagé par tous les projets : on n'y lit jamais de notes, sinon des
// notes déposées là fuiraient dans la page de chaque projet. Les notes viennent des arguments ou de --notes-dir.
if (!opt.notesDir && !notesArgs.length && !opt.noNotes) warn(tr("aucune note lue : passer les fichiers notes_*.json après la page, ou --notes-dir <dossier notes/ du projet> (--no-notes pour taire cet avertissement)"));

// --- Gabarit ---------------------------------------------------------------------------------------------
const tplCandidates = opt.template ? [opt.template] : [path.join(__dirname, "gabarit", "template.html")];
const tplPath = tplCandidates.find(p => fs.existsSync(p));
if (!tplPath) { console.error(tr("gabarit introuvable : ") + tplCandidates.join(" ; ")); process.exit(1); }
const tpl = fs.readFileSync(tplPath, "utf8");
// Repères d'injection : chacun une seule fois dans le gabarit.
const MARKS = { css: "/*__RETOURS_CSS__*/", module: "/*__RETOURS__*/", stockage: "/*__STOCKAGE__*/", data: "/*__DATA__*/null" };
for (const m of Object.values(MARKS)) if (tpl.split(m).length !== 2) { console.error(tr`le gabarit doit contenir une seule fois ${m} (${tplPath})`); process.exit(1); }
// Contrat Artifact : la publication ajoute elle-même doctype, html, head et body ; aucun script ni style externe
// (contrôlé plus bas sur le gabarit et sur chaque code injecté).
if (/<!doctype|<html[\s>]|<head[\s>]|<body[\s>]/i.test(tpl)) { console.error(tr`le gabarit ne doit contenir ni doctype, ni <html>, <head> ou <body> : la publication les ajoute (${tplPath})`); process.exit(1); }
// Ressource externe : script ou feuille chargés par URL, @import, ou url(...) vers http(s) ou « // ». Une URI data:
// (une icône SVG et son xmlns http://www.w3.org/2000/svg, par exemple) ne commence pas par « // » : elle passe.
// Les données (data.json) ne sont pas lues ici : leurs liens https:// sont des liens, et leurs images sont vérifiées plus bas.
// Les motifs CSS ne valent que pour le gabarit et retours.css : un adaptateur peut écrire new URL("https://…").
const EXTERNE_HTML = /<script\b[^>]*\bsrc\s*=|<link\b/i, EXTERNE_CSS = /@import\b|url\(\s*['"]?\s*(https?:)?\/\//i;
const externe = (c, ou, css) => { const m = c.match(EXTERNE_HTML) || (css && c.match(EXTERNE_CSS)); if (m) { console.error(tr`ressource externe interdite (${ou}) : « ${m[0]} » ; la page publiée doit tout contenir`); process.exit(1); } };
externe(tpl, tplPath, true);

// --- Module retours et adaptateur de stockage -------------------------------------------------------------
if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(opt.stockage)) { console.error(tr`--stockage : nom invalide « ${opt.stockage} » (a-z, 0-9, tirets)`); process.exit(1); }
const RETOURS_DIR = path.join(__dirname, "retours");
const readCode = p => { try { return fs.readFileSync(p, "utf8").replace(/^﻿/, ""); } catch (e) { console.error(tr`lecture impossible de ${p} : ${e.message}`); process.exit(1); } };
const stockagePath = path.join(RETOURS_DIR, `stockage-${opt.stockage}.js`);
if (!fs.existsSync(stockagePath)) {
	const dispo = fs.existsSync(RETOURS_DIR) ? fs.readdirSync(RETOURS_DIR).map(f => (f.match(/^stockage-(.+)\.js$/) || [])[1]).filter(Boolean) : [];
	console.error(tr`adaptateur de stockage introuvable : ${stockagePath} (disponibles : ${dispo.join(", ") || tr("aucun")})`); process.exit(1);
}
const code = { css: readCode(path.join(RETOURS_DIR, "retours.css")), module: readCode(path.join(RETOURS_DIR, "retours.js")), stockage: readCode(stockagePath) };
if (!/\bwindow\.Retours\s*=/.test(code.module)) { console.error(tr("retours.js doit définir window.Retours")); process.exit(1); }
if (!/\bwindow\.RetoursStockage\s*=/.test(code.stockage)) { console.error(tr`${path.basename(stockagePath)} doit définir window.RetoursStockage`); process.exit(1); }
// Le module ne dépend d'aucun stockage : il ne parle jamais à window.claude (c'est le rôle de l'adaptateur). Garde
// textuelle, pas une preuve : window, globalThis ou self suivis de .claude ou ["claude"], ou un claude global nu
// employé comme objet (claude.use, claude?.use). Les textes « claude.ai » ne sont pas visés.
if (/\b(window|globalThis|self)\s*(\?\.\s*|\.\s*)claude\b|\b(window|globalThis|self)\s*(\?\.\s*)?\[\s*["'`]claude["'`]\s*\]|(^|[^.\w$])claude\s*(\?\.|\.)\s*use\b/.test(code.module)) { console.error(tr("retours.js ne doit pas référencer window.claude : passer par l'adaptateur de stockage")); process.exit(1); }
for (const [k, c] of Object.entries(code)) {
	externe(c, k === "module" ? "retours.js" : k === "css" ? "retours.css" : path.basename(stockagePath), k === "css");
	// « <!-- » dans un script ferait entrer l'analyseur HTML dans un état d'échappement : refusé plutôt que réécrit.
	if (c.includes("<!--")) { console.error(tr`« <!-- » interdit dans le code injecté (${k})`); process.exit(1); }
	for (const m of Object.values(MARKS)) if (c.includes(m)) { console.error(tr`le code injecté (${k}) contient le repère ${m}`); process.exit(1); }
}

// --- Données ---------------------------------------------------------------------------------------------
const d = readJson(dataPath);
if (!d || typeof d !== "object" || Array.isArray(d)) { console.error(tr("data.json : un objet est attendu")); process.exit(1); }
if (!isStr(d.title)) err(tr("data.title : texte non vide attendu"));
for (const k of ["subtitle", "intro", "generated"]) if (d[k] !== undefined && typeof d[k] !== "string") err(tr`data.${k} : texte attendu`);
if (!d.generated) { d.generated = new Date().toISOString(); warn(tr("data.generated absent : date de construction utilisée (l'exporteur devrait l'écrire)")); }
if (d.kinds !== undefined && (typeof d.kinds !== "object" || Array.isArray(d.kinds))) err(tr("data.kinds : objet { sorte: libellé } attendu"));
if (!Array.isArray(d.tabs) || !d.tabs.length) err(tr("data.tabs : liste non vide attendue"));
// Textes d'interface (ui, ui.notes, ui.fb…) : du texte seulement, rangé dans des objets ou des listes (ui.fb.cats).
// Le gabarit et le module les échappent à l'affichage ; un nombre, un booléen ou null trahit une erreur d'exporteur.
const textesSeulement = (v, ou) => {
	if (typeof v === "string") return;
	if (Array.isArray(v)) return v.forEach((x, i) => textesSeulement(x, `${ou}[${i}]`));
	if (v && typeof v === "object") return Object.entries(v).forEach(([k, x]) => textesSeulement(x, `${ou}.${k}`));
	err(tr`${ou} : texte attendu (reçu ${show(v)})`);
};
if (d.ui !== undefined) { if (!d.ui || typeof d.ui !== "object" || Array.isArray(d.ui)) err(tr("data.ui : objet attendu")); else textesSeulement(d.ui, "data.ui"); }

// Suivi par fiche (25/12/2026) : les états que l'équipe peut poser sur une fiche ; posés dans le Wiki, gardés par le serveur.
if (d.suivi !== undefined) {
	const s = d.suivi;
	if (!s || typeof s !== "object" || Array.isArray(s) || !isStr(s.titre) || s.titre.length > 80 || !Array.isArray(s.etats) || s.etats.length < 2 || s.etats.length > 8) err(tr("data.suivi : { titre (80 caractères au plus), etats: [[id, libellé, ton?], …] } attendu, de 2 à 8 états"));
	else {
		const vus = new Set();
		for (const e of s.etats) {
			if (!Array.isArray(e) || e.length < 2 || e.length > 3 || typeof e[0] !== "string" || !/^[a-z0-9-]{1,30}$/.test(e[0]) || !isStr(e[1]) || e[1].length > 40 || !TONES.has(e[2] || "")) { err(tr`data.suivi : état invalide ${show(e)} ([id a-z 0-9 -, libellé de 40 caractères au plus, ton facultatif : accent|good|warn|bad|muted])`); continue; }
			if (vus.has(e[0])) err(tr`data.suivi : état « ${e[0]} » en double`);
			vus.add(e[0]);
		}
	}
	if (opt.stockage !== "http") warn(tr("data.suivi : le suivi par fiche demande le serveur (stockage http) ; il n'est pas affiché ici"));
}

// Un lien interne peut citer l'id brut du projet : « #onglet--reminder.monthly » devient « #onglet--reminder-monthly ».
// La partie onglet (avant le premier « -- ») est gardée ; « --- » désigne une section.
function normAnchor(a) {
	const i = a.indexOf("--");
	if (i < 0) return a;
	const tab = a.slice(0, i), rest = a.slice(i + 2);
	// Une page rédigée a des parties : « #guide--sessions--duree-de-vie ».
	if (tab === ongletPages && !rest.startsWith("-")) return [tab, ...rest.split("--").map(slug)].join("--");
	return rest.startsWith("-") ? `${tab}---${slug(rest.slice(1))}` : `${tab}--${slug(rest)}`;
}

// Valeur de champ qui ressemble à un chemin d'image (res://…/x.png, ….png) : l'exporteur a écrit le chemin au lieu de
// l'image. Un avertissement, pas une erreur (un champ « Fichier » peut vouloir montrer le chemin) ; regroupé en une
// ligne. Sur l'extension seulement : un res:// de scène (.tscn) ou de script (.gd) montré exprès n'est pas une image.
const ETATS_SOURCE = new Set(["changee", "absente", "deplacee", "non-scellee"]);
const ongletPages = (Array.isArray(d.tabs) ? d.tabs : []).filter(t => t && t.pages === true).map(t => t.id)[0] || "";
const pages = [];   // [{ ...lirePage(), it, ancre }]
// Une page : { id, kind, name, subtitle?, page: "<Markdown>", sources?: [{ ref, etat?, url? }], verifie?: { date, commit? }, images?: { chemin: "data:…" } }.
function validerPage(tab, it, w) {
	if (!isStr(it.page)) return err(tr`${w} : page (texte Markdown) attendue dans un onglet « pages: true »`);
	if (it.sources !== undefined && (!Array.isArray(it.sources) || !it.sources.every(s => s && isStr(s.ref) && (s.etat === undefined || ETATS_SOURCE.has(s.etat)) && (s.url === undefined || /^https:\/\//.test(s.url))))) { err(tr`${w} : sources : liste de { ref, etat? (${[...ETATS_SOURCE].join(", ")}), url? (https://) } attendue`); it.sources = []; }
	if (it.verifie !== undefined && (!it.verifie || typeof it.verifie !== "object" || !isStr(it.verifie.date) || (it.verifie.commit !== undefined && typeof it.verifie.commit !== "string"))) { err(tr`${w} : verifie : { date, commit? } attendu`); delete it.verifie; }
	if (it.images !== undefined && (!it.images || typeof it.images !== "object" || Array.isArray(it.images) || !Object.values(it.images).every(x => typeof x === "string"))) { err(tr`${w} : images : { chemin: URI data: } attendu`); delete it.images; }
	const p = lirePage(String(it.id), it.page), ancre = `${tab.id}--${slug(it.id)}`;
	p.titre = isStr(it.name) ? it.name : p.titre;
	for (const s of p.sections) anchors.add(`${ancre}--${s.id}`);
	pages.push({ ...p, it, ancre });
}

const IMAGE_EN_TEXTE = /\.(png|jpe?g|webp|svg|gif)$/i;
const imagesEnTexte = [];
const anchors = new Set();
const kindsUsed = new Map();
const links = [];
// Anciennes refs déclarées (renommage) et ids par sorte : un alias ne doit pas désigner un autre élément de même sorte.
const alias = [], idsParSorte = new Map();
let itemCount = 0;
const tabIds = new Set();
for (const [ti, tab] of (Array.isArray(d.tabs) ? d.tabs : []).entries()) {
	const where = tr`onglet ${ti + 1}`;
	if (!tab || !isStr(tab.id)) { err(tr`${where} : id manquant`); continue; }
	if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(tab.id)) err(tr`onglet « ${tab.id} » : l'id ne doit contenir que a-z, 0-9 et des tirets simples (ancre d'URL)`);
	if (RESERVED.has(tab.id) || tab.id.startsWith("comment-")) err(tr`onglet « ${tab.id} » : id réservé (claude.ai ou onglets de notes)`);
	if (tabIds.has(tab.id)) err(tr`onglet « ${tab.id} » : id en double`);
	tabIds.add(tab.id); anchors.add(tab.id);
	if (!isStr(tab.label)) err(tr`onglet « ${tab.id} » : label manquant`);
	// Vue tableau (étape 3.7, L2) : colonnes déclarées par l'exporteur, libellés de champs (sinon déduites par la page).
	if (tab.columns !== undefined && (!Array.isArray(tab.columns) || !tab.columns.length || tab.columns.length > 12 || !tab.columns.every(isStr))) err(tr`onglet « ${tab.id} » : columns doit être une liste de 1 à 12 libellés de champs (vue tableau)`);
	// Galerie (01/12/2026) : l'image de chaque fiche en grand, le reste replié ; pour un onglet d'écrans ou de visuels.
	if (tab.galerie !== undefined && typeof tab.galerie !== "boolean") err(tr`onglet « ${tab.id} » : galerie doit valoir true ou false`);
	else if (tab.suivi !== undefined && typeof tab.suivi !== "boolean") err(tr`onglet « ${tab.id} » : suivi doit valoir true ou false`);
	// Un onglet d'écrans hors galerie (07/12/2026) : rendu à l'agent, qui l'aurait cadré avec une méthode d'avant la galerie.
	else if (tab.galerie !== true && /[ée]cran|screen|capture/i.test(`${tab.id} ${isStr(tab.label) ? tab.label : ""}`) && Array.isArray(tab.sections) && tab.sections.some(s => Array.isArray(s?.items) && s.items.length))
		warn(tr`onglet « ${isStr(tab.label) ? tab.label : tab.id} » : un onglet d'écrans s'affiche en galerie (« galerie: true » dans l'onglet : captures en grand, parcours d'écran en écran ; METHODE § 4, « Écrans »)`);
	// Rendu et santé des pages : calculés ici, jamais reçus (le gabarit pose ce HTML tel quel).
	delete tab.sante;
	if (tab.pages !== undefined && typeof tab.pages !== "boolean") err(tr`onglet « ${tab.id} » : pages doit valoir true ou false`);
	else if (tab.pages && tab.id !== ongletPages) err(tr`onglet « ${tab.id} » : un seul onglet « pages: true » (déjà « ${ongletPages} »)`);
	if (!Array.isArray(tab.sections)) { err(tr`onglet « ${tab.id} » : sections (liste) manquante`); continue; }
	const secIds = new Set(), itemSlugs = new Map();
	for (const [si, sec] of tab.sections.entries()) {
		const sw = tr`onglet « ${tab.id} », section ${si + 1}`;
		if (!sec || !isId(sec.id)) { err(tr`${sw} : id manquant`); continue; }
		if (secIds.has(slug(sec.id))) err(tr`${sw} : id de section en double (${sec.id})`);
		secIds.add(slug(sec.id)); anchors.add(`${tab.id}---${slug(sec.id)}`);
		if (!isStr(sec.title)) err(tr`${sw} : title manquant`);
		if (!Array.isArray(sec.items)) { err(tr`${sw} : items (liste) manquante`); continue; }
		for (const [ii, it] of sec.items.entries()) {
			const iw = tr`onglet « ${tab.id} », section « ${sec.id} », élément ${ii + 1}`;
			if (!it || typeof it !== "object") { err(tr`${iw} : objet attendu`); continue; }
			if (!isId(it.id)) { err(tr`${iw} : id manquant (utiliser l'identifiant du projet, jamais un index)`); continue; }
			const s = slug(it.id);
			if (itemSlugs.has(s)) err(tr`${iw} : id « ${it.id} » en double dans l'onglet (ou même ancre que « ${itemSlugs.get(s)} »)`);
			itemSlugs.set(s, it.id); anchors.add(`${tab.id}--${s}`);
			const iw2 = `${iw} (${it.id})`;
			delete it.rendu;
			if (tab.pages === true) validerPage(tab, it, iw2);
			else if (it.page !== undefined) err(tr`${iw2} : page : seulement dans un onglet « pages: true »`);
			if (!isStr(it.kind)) err(tr`${iw2} : kind manquant`);
			else if (RESERVED_KINDS.has(it.kind)) err(tr`${iw2} : kind « ${it.kind} » réservé au gabarit (${[...RESERVED_KINDS].join(", ")})`);
			else kindsUsed.set(it.kind, (kindsUsed.get(it.kind) || 0) + 1);
			if (!isStr(it.name)) err(tr`${iw2} : name manquant`);
			if (isStr(it.kind)) { if (!idsParSorte.has(it.kind)) idsParSorte.set(it.kind, new Set()); idsParSorte.get(it.kind).add(String(it.id)); }
			if (it.anciennes_refs !== undefined) {
				if (!Array.isArray(it.anciennes_refs) || !it.anciennes_refs.every(isId)) err(tr`${iw2} : anciennes_refs doit être une liste d'identifiants (les refs d'avant un renommage)`);
				else for (const a of it.anciennes_refs) {
					if (String(a) === String(it.id)) err(tr`${iw2} : anciennes_refs contient l'id de l'élément lui-même`);
					else alias.push([it.kind, String(a), iw2]);
				}
			}
			// Schéma (07/12/2026) : nœuds et liens dessinés en image SVG par schema-svg.js, au moment d'écrire la page.
			if (it.schema !== undefined) {
				validerSchema(it.schema, iw2).forEach(err);
				if (it.image !== undefined) warn(tr`${iw2} : image et schema : l'image est gardée, le schéma n'est pas dessiné`);
			}
			if (it.image !== undefined) {
				if (typeof it.image !== "string") err(tr`${iw2} : image doit être un texte`);
				else if (/^(https?:)?\/\//i.test(it.image)) err(tr`${iw2} : image externe bloquée par la page publiée ; utiliser une URI data:${opt.stockage === "http" ? "" : tr(" ou un fichier publié à côté (chemin relatif)")}`);
				// Serveur (stockage http) : seule la page est servie, aucun fichier à côté ; un chemin relatif serait une image cassée.
				else if (opt.stockage === "http" && it.image && !/^data:/i.test(it.image)) err(tr`${iw2} : image « ${it.image.slice(0, 60)} » : URI data: seulement avec le stockage http (aucun fichier n'est servi à côté de la page)`);
			}
			// Étape 3.9 : image agrandie au clic (L10), même règle que image ; statut et origine de l'élément (L4).
			if (it.image_grande !== undefined) {
				if (typeof it.image_grande !== "string" || !it.image_grande) err(tr`${iw2} : image_grande doit être un texte`);
				else if (/^(https?:)?\/\//i.test(it.image_grande)) err(tr`${iw2} : image_grande externe bloquée par la page publiée ; utiliser une URI data:`);
				else if (opt.stockage === "http" && !/^data:/i.test(it.image_grande)) err(tr`${iw2} : image_grande : URI data: seulement avec le stockage http`);
				if (it.image === undefined) err(tr`${iw2} : image_grande sans image (la petite image de la fiche est celle qu'on clique)`);
			}
			if (it.statut !== undefined && !STATUTS_EL.has(it.statut)) err(tr`${iw2} : statut « ${it.statut} » inconnu (${[...STATUTS_EL].join(", ")})`);
			if (it.origine !== undefined && !ORIGINES_EL.has(it.origine)) err(tr`${iw2} : origine « ${it.origine} » inconnue (${[...ORIGINES_EL].join(", ")})`);
			if (it.badges !== undefined) {
				if (!Array.isArray(it.badges)) err(tr`${iw2} : badges doit être une liste`);
				else for (const b of it.badges) if (!(isStr(b) || (b && isStr(b.text) && TONES.has(b.tone || "")))) err(tr`${iw2} : badge invalide ${show(b)} (texte, ou { text, tone: accent|good|warn|bad|muted })`);
			}
			if (it.fields !== undefined) {
				if (!Array.isArray(it.fields)) err(tr`${iw2} : fields doit être une liste de [libellé, valeur]`);
				else for (const f of it.fields) {
					if (!Array.isArray(f) || f.length !== 2 || !isStr(f[0])) { err(tr`${iw2} : champ invalide ${show(f)}`); continue; }
					const v = f[1];
					if (!(okScalar(v) || (Array.isArray(v) && v.length && v.every(okScalar)))) err(tr`${iw2} : « ${f[0]} » : texte, nombre, booléen ou liste non vide de ceux-ci attendu, reçu ${show(v)} (l'exporteur a-t-il sérialisé un objet ou lu la mauvaise donnée ?)`);
					else if ([].concat(v).some(x => typeof x === "string" && /\b(undefined|NaN)\b|\[object Object\]/.test(x))) err(tr`${iw2} : « ${f[0]} » contient ${show(v)}`);
					else for (const x of [].concat(v)) if (typeof x === "string" && !/^data:/i.test(x.trim()) && IMAGE_EN_TEXTE.test(x.trim())) imagesEnTexte.push(`${tab.id}/${it.id} « ${f[0].replace(/\s+/g, " ").trim()} » = ${x.replace(/\s+/g, " ").trim().slice(0, 80)}`);
				}
			}
			if (it.table !== undefined) {
				const t = it.table;
				if (!t || typeof t !== "object" || !Array.isArray(t.rows) || !t.rows.length) err(tr`${iw2} : table attendue sous la forme { head: [..], rows: [[..], ..] }`);
				else {
					if (t.head !== undefined && (!Array.isArray(t.head) || !t.head.every(okScalar))) err(tr`${iw2} : table.head doit être une liste de textes`);
					for (const r of t.rows) {
						if (!Array.isArray(r) || !r.every(okScalar)) { err(tr`${iw2} : ligne de table invalide ${show(r)} (textes ou nombres)`); continue; }
						if (Array.isArray(t.head) && r.length !== t.head.length) err(tr`${iw2} : ligne de table de ${r.length} cases pour ${t.head.length} colonnes : ${show(r)}`);
					}
				}
			}
			if (it.list !== undefined && (!Array.isArray(it.list) || !it.list.every(x => typeof x === "string" || (typeof x === "number" && Number.isFinite(x))))) err(tr`${iw2} : list doit être une liste de textes`);
			if (it.text !== undefined && typeof it.text !== "string") err(tr`${iw2} : text doit être un texte`);
			if (it.links !== undefined) {
				if (!Array.isArray(it.links)) err(tr`${iw2} : links doit être une liste de [libellé, '#ancre']`);
				else for (const l of it.links) {
					if (!Array.isArray(l) || l.length !== 2 || !isStr(l[0]) || !isStr(l[1])) { err(tr`${iw2} : lien invalide ${show(l)}`); continue; }
					if (l[1].startsWith("#")) { l[1] = "#" + normAnchor(l[1].slice(1)); links.push([iw2, l[1].slice(1)]); }
					else if (!/^https:\/\//.test(l[1])) err(tr`${iw2} : lien « ${l[1]} » : '#ancre' ou https:// attendu`);
				}
			}
			itemCount++;
		}
	}
}
for (const [k, a, w] of alias) if (idsParSorte.get(k)?.has(a)) err(tr`${w} : anciennes_refs « ${a} » est l'id d'un autre élément de sorte « ${k} » (les retours de cet élément changeraient de fiche)`);
for (const k of kindsUsed.keys()) if (!(d.kinds || {})[k]) warn(tr`sorte « ${k} » sans libellé dans data.kinds (affichée telle quelle)`);
if (imagesEnTexte.length) warn(tr`image écrite comme du texte : ${imagesEnTexte.length} valeur(s) de champ ressemblent à un chemin d'image (${imagesEnTexte.slice(0, 3).join(" ; ")}${imagesEnTexte.length > 3 ? " ; …" : ""}) : ` +
	tr("lire le fichier source de l'image, la réduire (64 à 128 px) et l'écrire en URI data: dans « image » de l'élément (methode/exporteurs.md, « Images »)"));

// --- Notes datées (règles : valider-notes.js) ----------------------------------------------------------
let notesPaths = [];
if (notesArgs.length) notesPaths = notesArgs;
else if (!opt.noNotes && opt.notesDir && fs.existsSync(opt.notesDir)) notesPaths = fs.readdirSync(opt.notesDir).filter(f => FICHIER_NOTES.test(f)).map(f => path.join(opt.notesDir, f));
for (const p of notesPaths) if (!fs.existsSync(p)) { console.error(tr("notes introuvables : ") + p); process.exit(1); }
// La série la plus récente d'abord, toujours.
const sets = trierSeries(notesPaths.map(p => ({ fichier: path.basename(p), n: readJson(p) })));
const verdict = validerNotes(sets);
verdict.erreurs.forEach(err); verdict.avertissements.forEach(warn);
// Pages rédigées : ce qu'elles laissent à trancher (contradictions, questions) rejoint « À valider », avec les mêmes
// réponses ; la ref est stable (guide:<page>:<encadré>). Pas de notes (testeur externe) : pas de points non plus.
const examen = pages.length ? examiner(pages) : null;
delete d.explique;
const nbNotes = sets.length;
if (examen) {
	for (const e of examen.erreurs) err(tr`page « ${e.page} »${e.ligne ? tr`, ligne ${e.ligne}` : ""} : ${e.message}`);
	const points = opt.noNotes ? [] : pages.flatMap(p => p.encadres.map(e => ({ id: `guide:${p.id}:${e.id}`, text: e.texte, milestone: tr("Pages"), theme: e.sorte === "contradiction" ? tr("Contradictions") : tr("Questions ouvertes"),
		depends: `${p.titre}${e.sources.length ? " · " + e.sources.join(", ") : ""}`, lien: `${p.ancre}--${e.sorte}-${e.id}` })));
	if (points.length) sets.unshift({ fichier: "guide", n: { title: tr("Relevé dans les pages"), label: tr("Relevé dans les pages"), milestones: { [tr("Pages")]: tr("Contradictions et questions laissées par les pages") }, changes: [], measures: [], validations: points } });
	for (const p of pages) for (const e of p.encadres) anchors.add(`${p.ancre}--${e.sorte}-${e.id}`);
}
if (sets.length) d.notes = { sets: sets.map(s => s.n) };
const total = key => totalNotes(sets, key);
for (const a of ancresNotes(sets)) anchors.add(a);
for (const [w, a] of links) if (!anchors.has(a)) err(tr`${w} : lien vers #${a}, ancre inconnue (onglet, onglet--élément ou onglet---section)`);

// --- Santé des pages, et liens entre fiches et pages ------------------------------------------------------
const lienPage = new Map();
if (examen && !errors.length) {
	const parId = new Map(pages.map(p => [p.id, p])), sujets = indexSujets(pages), explique = {}, inconnus = [];
	const cibleDe = (sorte, c) => sorte === "page" ? parId.get(c) : sujets.get(slug(c));
	for (const p of pages) lienPage.set(p, {
		page: (sorte, c, s) => { const q = cibleDe(sorte, c); return q ? q.ancre + (s ? "--" + slug(s) : "") : null; },
		fiche: (c, ligne) => { const a = normAnchor(c); if (anchors.has(a)) return a; inconnus.push(`${p.id}${ligne ? ":" + ligne : ""} → #${c}`); return null; },
	});
	for (const p of pages) for (const l of p.liens) if (l.sorte === "fiche") {
		const a = lienPage.get(p).fiche(l.cible, l.ligne);
		if (a && a.split("--")[0] !== ongletPages && a.includes("--")) { const x = Object.hasOwn(explique, a) ? explique[a] : (explique[a] = []); if (!x.some(y => y[1] === p.ancre)) x.push([p.titre, p.ancre]); }
	}
	if (inconnus.length) warn(tr`pages : ${inconnus.length} lien(s) vers une ancre inconnue, affichés sans lien : ${inconnus.slice(0, 5).join(" ; ")}${inconnus.length > 5 ? " ; …" : ""}`);
	if (Object.keys(explique).length) d.explique = explique;
	for (const p of pages) p.perimees = (p.it.sources || []).filter(s => (s.etat === "changee" || s.etat === "absente") && p.sources.some(x => x.ref === s.ref));
	const relire = pages.filter(p => p.perimees.length), code = c => examen.avertissements.filter(a => a.code === c).map(a => a.page), nom = id => [parId.get(id).titre, parId.get(id).ancre];
	if (relire.length) warn(tr`pages à relire, leur code a changé depuis leur vérification : ${relire.map(p => p.id).join(", ")} (vaevia pages check)`);
	const encadres = sorte => pages.flatMap(p => p.encadres.filter(e => e.sorte === sorte).map(e => [p.titre, `${p.ancre}--${sorte}-${e.id}`]));
	d.tabs.find(t => t.id === ongletPages).sante = {
		relire: relire.map(p => nom(p.id)), aEcrire: examen.sujets.map(s => [s.nom, s.pages.map(nom)]), orphelines: code("orpheline").map(nom), sansSource: code("sans-source").map(nom),
		contradictions: encadres("contradiction"), questions: encadres("question"),
	};
}

// --- Changements depuis le build précédent (L1) ---------------------------------------------------------
// Illisible ou absent : un avertissement, jamais un échec (le build lui-même est bon).
let changements = null, precedentLu = false;
if (opt.precedent) {
	let p = null;
	try { p = JSON.parse(fs.readFileSync(opt.precedent, "utf8").replace(/^﻿/, "")); } catch (e) { warn(tr`--precedent : lecture impossible (${e.message}) ; page construite sans les changements`); }
	if (p && typeof p === "object" && !Array.isArray(p)) { precedentLu = true; changements = calculerChangements(p, d); if (changements) d.changements = changements; }
	else if (p) warn(tr("--precedent : un objet est attendu ; page construite sans les changements"));
}

// --- Schémas : dessinés après le calcul des changements (qui compare les nœuds et les liens, pas l'image) -------
if (!errors.length) for (const tab of d.tabs) for (const sec of tab.sections || []) for (const it of sec.items || []) if (it && it.schema !== undefined) {
	if (it.image === undefined) it.image = imageSchema(it.schema);
	delete it.schema;
}

// --- Pages : mises en page après le calcul des changements (qui compare leur texte) -------------------------------
if (!errors.length) for (const p of pages) {
	const it = p.it, donnees = new Map((it.sources || []).map(s => [s.ref, s])), l = lienPage.get(p);
	const r = rendrePage(p, { ancre: p.ancre, lienPage: l.page, lienFiche: c => { const a = normAnchor(c); return anchors.has(a) ? a : null; }, images: it.images, etats: new Map([...donnees].map(([k, s]) => [k, s.etat])), aValider: !opt.noNotes });
	for (const a of r.avertissements) warn(tr`page « ${p.id} »${a.ligne ? tr`, ligne ${a.ligne}` : ""} : ${a.message}`);
	const parId = new Map(pages.map(q => [q.id, q]));
	it.rendu = { html: r.html, plan: r.plan, retours: p.retours.length, perimee: p.perimees.length, encadres: p.encadres.length,
		sources: p.sources.map(s => { const x = donnees.get(s.ref) || {}; return { ref: s.ref, ...(s.url || x.url ? { url: s.url || x.url } : {}), ...(x.etat ? { etat: x.etat } : {}) }; }),
		citee: [...examen.entrants.get(p.id)].map(id => [parId.get(id).titre, parId.get(id).ancre]) };
	for (const k of ["page", "images", "sources"]) delete it[k];
}

// --- Rapport et écriture ---------------------------------------------------------------------------------
for (const w of warnings) console.warn("attention : " + w);
if (errors.length) {
	for (const e of errors.slice(0, 60)) console.error(tr("erreur : ") + e);
	if (errors.length > 60) console.error(tr`… et ${errors.length - 60} autres erreurs`);
	process.exit(1);
}
// Tout « < » des données devient la séquence unicode u003c précédée d'un antislash (valide en JSON et en JS) :
// aucune donnée ne peut fermer la balise <script> ni ouvrir un commentaire HTML ; U+2028 et U+2029 aussi échappés.
const BS = String.fromCharCode(92), LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const json = JSON.stringify(d).replace(/</g, BS + "u003c").split(LS).join(BS + "u2028").split(PS).join(BS + "u2029");
const escHtml = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// Tout « </ » du code injecté devient « <\/ » (même sens dans une chaîne, un gabarit littéral, une expression
// régulière ou un commentaire JS, et dans un commentaire ou une chaîne CSS) : rien ne peut fermer <script> ou <style>.
const safe = c => c.split("</").join("<" + BS + "/");
const inject = { [MARKS.css]: safe(code.css), [MARKS.module]: safe(code.module), [MARKS.stockage]: safe(code.stockage), [MARKS.data]: json };
// Un seul passage, remplacement par fonction : le contenu injecté n'est jamais relu (ni « $& », ni repère qu'il contiendrait).
const reMarks = new RegExp(Object.keys(inject).map(m => m.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|"), "g");
let out = tpl.replace(reMarks, m => inject[m]);
// Le <title> de la page (nom de l'artefact dans la galerie) vient de data.title ; il doit rester dans les 8 premiers Ko.
out = out.replace(/<title>[^<]*<\/title>/, () => `<title>${escHtml(d.title)}</title>`);
if (out.indexOf("<title>") > 8192) console.warn("attention : " + tr("le <title> n'est pas dans les 8 premiers Ko de la page"));
// Contrôle de syntaxe de chaque script en ligne.
const scripts = [...out.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (!scripts.length) { console.error(tr("aucun <script> dans la page")); process.exit(1); }
for (const js of scripts) { try { new Function(js); } catch (e) { console.error(tr("script de la page invalide : ") + e.message); process.exit(1); } }
const kb = Buffer.byteLength(out, "utf8") / 1024;
if (kb > 16 * 1024) { console.error(tr`page trop lourde : ${kb.toFixed(0)} Ko (16 Mo au plus, images data: comprises)`); process.exit(1); }
if (kb > 2 * 1024) console.warn("attention : " + tr`page de ${(kb / 1024).toFixed(1)} Mo ; la page est relue avant chaque publication et se charge sur téléphone : réduire les icônes et raccourcir les extraits`);
if (!opt.check) { fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true }); fs.writeFileSync(outPath, out); }
const kinds = [...kindsUsed.entries()].map(([k, n]) => `${k} ${n}`).join(", ");
console.log(tr`${opt.check ? "VALIDE" : "OK"} ${kb.toFixed(0)} Ko · ${d.tabs.length} onglets · ${itemCount} éléments (${kinds}) · ` +
	(pages.length ? tr`pages : ${pages.length} · ` : "") + (nbNotes ? tr`notes : ${nbNotes} fichier(s), ${total("changes")} nouveautés, ${total("measures")} mesures, ${total("validations")} points à valider` : tr("sans notes")) +
	(precedentLu ? tr` · changements : ${changements ? tr`${changements.modifies.length} modifiés, ${changements.ajoutes.length} ajoutés, ${changements.retires.length} retirés${changements.coupes ? tr` (+${changements.coupes} non listés)` : ""}` : "aucun"}` : "") +
	tr` · stockage ${opt.stockage} · gabarit ${tplPath}${opt.check ? "" : " -> " + outPath}`);
