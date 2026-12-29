// Pages rédigées du Wiki, le « guide » (29/12/2026) : lecture et contrôles, partagés par build.js (qui les met en page,
// pages-rendu.js) et par la CLI (cli/pages.ts, « vaevia pages »). Aucun accès au disque ici, aucune dépendance (CommonJS).
//
// Une page est un fichier Markdown du dépôt du projet : un en-tête facultatif, puis le texte. Elle explique (comment une
// chose marche, pourquoi elle est ainsi) ; les valeurs restent sur les fiches, lues dans le projet par l'exporteur.
//   ---
//   titre: Les sessions
//   resume: Comment une personne reste connectée, et ce qui la déconnecte.
//   groupe: Serveur
//   ordre: 20
//   alias: [session, cookie de session]
//   retours: [Ab12Cd34Ef56Gh78Ij90]
//   ---
// Citation d'une source, à la fin du passage qu'elle appuie : ^[chemin/fichier.ts:10-42] ; plusieurs : ^[a.ts:3; b.md].
// Liens : [texte](autre-page.md), [texte](autre-page.md#section), [texte](#onglet--fiche) vers une fiche du Wiki,
// [[Sujet]] ou [[Sujet|texte]] vers une page par son nom ; si elle n'existe pas encore, le sujet est « à écrire ».
// Encadrés : > [!CONTRADICTION] id (deux sources qui se contredisent), > [!QUESTION] id (ce que rien ne prouve),
// > [!NOTE]. Les deux premiers rejoignent « À valider ». Schémas : blocs ```mermaid (flowchart et sequenceDiagram).
"use strict";
const { slug } = require("./valider-notes.js");
const { tr } = require("./langue.js");

const MAX_PAGES = 200, MAX_CARACTERES = 60000;
const NOM_PAGE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
// Noms d'en-tête acceptés (anglais → français).
const CLES = { title: "titre", summary: "resume", group: "groupe", order: "ordre", aliases: "alias", feedback: "retours", "résumé": "resume" };
const CONNUES = new Set(["titre", "resume", "groupe", "ordre", "alias", "retours"]);
const SORTES_ENCADRE = { contradiction: "contradiction", question: "question", note: "note", "à-vérifier": "question", "a-verifier": "question", open: "question" };

// --- En-tête ----------------------------------------------------------------------------------------------------------
function lireEntete(texte) {
	const lignes = String(texte).replace(/^\uFEFF/, "").split(/\r?\n/);
	const champs = {}, inconnues = [];
	let debut = 0;
	if (lignes[0] && lignes[0].trim() === "---") {
		const fin = lignes.findIndex((l, i) => i > 0 && l.trim() === "---");
		if (fin > 0) {
			for (const l of lignes.slice(1, fin)) {
				const m = l.match(/^([\p{L}_-]+)\s*:\s*(.*)$/u);
				if (!m) continue;
				const k = CLES[m[1].toLowerCase()] || m[1].toLowerCase();
				if (!CONNUES.has(k)) { inconnues.push(m[1]); continue; }
				champs[k] = m[2].trim().replace(/^(["'])(.*)\1$/, "$2");
			}
			debut = fin + 1;
		}
	}
	const liste = v => v === undefined ? [] : v.replace(/^\[|\]$/g, "").split(",").map(x => x.trim().replace(/^(["'])(.*)\1$/, "$2")).filter(Boolean);
	return { champs: { ...champs, alias: liste(champs.alias), retours: liste(champs.retours) }, inconnues, lignes, debut };
}

// --- Texte en ligne -----------------------------------------------------------------------------------------------------
// Source : « chemin », « chemin:12 », « chemin:12-40 » ou une adresse https. Rend null si elle est mal écrite.
function lireSource(brut) {
	const s = String(brut).trim();
	if (!s) return null;
	if (/^https:\/\/\S+$/.test(s)) return { ref: s, url: s };
	const m = s.match(/^(.*?)(?::(\d{1,7})(?:\s*[-–]\s*(\d{1,7}))?)?$/);
	const chemin = m[1].trim().replace(/^\.\//, "");
	if (!chemin || /[\\:*?"<>|\u0000-\u001f]/.test(chemin) || chemin.startsWith("/") || chemin.split("/").some(p => p === ".." || p === "")) return null;
	if (m[2] === undefined) return { ref: chemin, chemin };
	const debut = Number(m[2]), fin = m[3] === undefined ? debut : Number(m[3]);
	if (debut < 1 || fin < debut) return null;
	return { ref: `${chemin}:${debut}${fin > debut ? "-" + fin : ""}`, chemin, debut, fin };
}
// Fin d'une paire de crochets ouverte en i (crochets imbriqués : « app/[slug]/page.tsx »), -1 si elle ne se ferme pas.
function finCrochet(t, i) {
	let n = 0;
	for (let j = i; j < t.length; j++) { if (t[j] === "[") n++; else if (t[j] === "]" && --n === 0) return j; }
	return -1;
}
// Découpe un texte en morceaux : { t: "texte" | "code" | "gras" | "ital" | "lien" | "wiki" | "src" | "img", … }.
function lireLigne(t) {
	const o = [];
	let brut = "";
	const vider = () => { if (brut) { o.push({ t: "texte", v: brut }); brut = ""; } };
	const mot = c => c !== undefined && /[\p{L}\p{N}]/u.test(c);
	for (let i = 0; i < t.length;) {
		const c = t[i], r = t.slice(i);
		let m;
		if (c === "\\" && /[\\`*_[\]()#!^>|~-]/.test(t[i + 1] || "")) { brut += t[i + 1]; i += 2; continue; }
		if (c === "`" && (m = r.match(/^(`+)([\s\S]*?[^`])\1(?!`)/))) { vider(); o.push({ t: "code", v: m[2].replace(/^ (.*) $/, "$1") }); i += m[0].length; continue; }
		if (c === "^" && t[i + 1] === "[") {
			const f = finCrochet(t, i + 1);
			if (f > 0) { vider(); o.push({ t: "src", brut: t.slice(i + 2, f), sources: t.slice(i + 2, f).split(";").map(x => ({ brut: x.trim(), s: lireSource(x) })) }); i = f + 1; continue; }
		}
		if (c === "[" && t[i + 1] === "[" && (m = r.match(/^\[\[([^[\]|]+)(?:\|([^[\]]+))?\]\]/))) { vider(); o.push({ t: "wiki", cible: m[1].trim(), v: (m[2] || m[1]).trim() }); i += m[0].length; continue; }
		if (c === "!" && t[i + 1] === "[" && (m = r.match(/^!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/))) { vider(); o.push({ t: "img", alt: m[1], href: m[2] }); i += m[0].length; continue; }
		if (c === "[") {
			const f = finCrochet(t, i);
			if (f > 0 && (m = t.slice(f + 1).match(/^\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/))) { vider(); o.push({ t: "lien", href: m[1], enfants: lireLigne(t.slice(i + 1, f)) }); i = f + 1 + m[0].length; continue; }
		}
		if ((c === "*" || c === "_") && t[i + 1] === c && (m = r.match(c === "*" ? /^\*\*(?=\S)([\s\S]*?\S)\*\*/ : /^__(?=\S)([\s\S]*?\S)__(?![\p{L}\p{N}])/u)) && !(c === "_" && mot(t[i - 1]))) { vider(); o.push({ t: "gras", enfants: lireLigne(m[1]) }); i += m[0].length; continue; }
		if ((c === "*" || c === "_") && !(c === "_" && mot(t[i - 1])) && (m = r.match(c === "*" ? /^\*(?=[^\s*])([^*]*[^\s*])\*(?!\*)/ : /^_(?=[^\s_])([^_]*[^\s_])_(?![\p{L}\p{N}_])/u))) { vider(); o.push({ t: "ital", enfants: lireLigne(m[1]) }); i += m[0].length; continue; }
		brut += c; i++;
	}
	vider();
	return o;
}
// Texte nu d'une suite de morceaux (recherche, titres, points à valider) : sans balisage ni citations.
const texteNu = l => l.map(x => x.t === "src" || x.t === "img" ? "" : x.enfants ? texteNu(x.enfants) : x.v || "").join("");

// --- Blocs --------------------------------------------------------------------------------------------------------------
const LISTE = /^(\s*)([-*+]|\d{1,4}[.)])\s+(.*)$/;
const RANGEE = /^\s*\|.*\|\s*$/;
const cellules = l => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, "|"));
// lignes : [texte, numéro dans le fichier]. Rend les blocs, chacun avec sa ligne.
function lireBlocs(lignes) {
	const o = [];
	let i = 0;
	const vide = l => !l[0].trim();
	const special = l => /^\s{0,3}(#{1,6}\s|```|~~~|>|(-{3,}|\*{3,}|_{3,})\s*$)/.test(l[0]) || LISTE.test(l[0]) || RANGEE.test(l[0]);
	while (i < lignes.length) {
		const [t, n] = lignes[i];
		let m;
		if (vide(lignes[i])) { i++; continue; }
		if ((m = t.match(/^\s*(```+|~~~+)\s*([\w-]*)/))) {
			const f = lignes.findIndex((l, j) => j > i && l[0].trim().startsWith(m[1]) && !l[0].trim().slice(m[1].length).trim());
			const fin = f < 0 ? lignes.length : f;
			o.push({ t: "code", lang: m[2].toLowerCase(), v: lignes.slice(i + 1, fin).map(l => l[0]).join("\n"), ligne: n }); i = fin + 1; continue;
		}
		if ((m = t.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/))) { o.push({ t: "titre", n: m[1].length, l: lireLigne(m[2]), ligne: n }); i++; continue; }
		if (/^\s{0,3}(-{3,}|\*{3,}|_{3,})\s*$/.test(t)) { o.push({ t: "trait", ligne: n }); i++; continue; }
		if (/^\s{0,3}>/.test(t)) {
			const q = [];
			while (i < lignes.length && /^\s{0,3}>/.test(lignes[i][0])) { q.push([lignes[i][0].replace(/^\s{0,3}>\s?/, ""), lignes[i][1]]); i++; }
			const e = q[0][0].match(/^\s*\[!([\p{L}-]+)\]\s*(.*)$/u), sorte = e && SORTES_ENCADRE[e[1].toLowerCase()];
			if (e) o.push({ t: "encadre", sorte: sorte || "note", inconnue: sorte ? "" : e[1], id: e[2].trim(), blocs: lireBlocs(q.slice(1)), ligne: n });
			else o.push({ t: "citation", blocs: lireBlocs(q), ligne: n });
			continue;
		}
		if (RANGEE.test(t) && lignes[i + 1] && /^\s*\|(\s*:?-+:?\s*\|)+\s*$/.test(lignes[i + 1][0])) {
			const head = cellules(t).map(lireLigne), rows = [];
			i += 2;
			while (i < lignes.length && RANGEE.test(lignes[i][0])) { const c = cellules(lignes[i][0]).slice(0, head.length).map(lireLigne); while (c.length < head.length) c.push([]); rows.push(c); i++; }
			o.push({ t: "table", head, rows, ligne: n }); continue;
		}
		if ((m = t.match(LISTE))) {
			const retrait = m[1].length, ordonnee = /\d/.test(m[2]), items = [];
			while (i < lignes.length) {
				const x = lignes[i][0].match(LISTE);
				if (!x || x[1].length !== retrait || /\d/.test(x[2]) !== ordonnee) break;
				const dedans = [[x[3], lignes[i][1]]], creux = x[0].length - x[3].length;
				i++;
				while (i < lignes.length) {
					const l = lignes[i][0], s = l.match(/^\s*/)[0].length;
					if (!l.trim()) { const suite = lignes[i + 1]; if (suite && suite[0].trim() && suite[0].match(/^\s*/)[0].length > retrait) { dedans.push(["", lignes[i][1]]); i++; continue; } break; }
					if (s <= retrait && special(lignes[i])) break;
					if (s <= retrait && !lignes[i - 1][0].trim()) break;
					dedans.push([l.slice(Math.min(s, creux)), lignes[i][1]]); i++;
				}
				items.push(lireBlocs(dedans));
				if (i < lignes.length && vide(lignes[i]) && lignes[i + 1] && LISTE.test(lignes[i + 1][0]) && lignes[i + 1][0].match(LISTE)[1].length === retrait) i++;
			}
			o.push({ t: "liste", ordonnee, items, ligne: n }); continue;
		}
		const p = [];
		while (i < lignes.length && !vide(lignes[i]) && (!p.length || !special(lignes[i]))) { p.push(lignes[i][0].trim()); i++; }
		o.push({ t: "para", l: lireLigne(p.join(" ")), ligne: n });
	}
	return o;
}

// Parcourt les morceaux en ligne d'une page : f(morceau, ligne, bloc).
function parcourir(blocs, f) {
	const ligne = (l, b) => { for (const x of l) { f(x, b.ligne, b); if (x.enfants) ligne(x.enfants, b); } };
	for (const b of blocs) {
		if (b.l) ligne(b.l, b);
		if (b.blocs) parcourir(b.blocs, f);
		if (b.items) b.items.forEach(x => parcourir(x, f));
		if (b.head) { b.head.forEach(c => ligne(c, b)); b.rows.forEach(r => r.forEach(c => ligne(c, b))); }
	}
}
const texteBlocs = blocs => blocs.map(b => b.l ? texteNu(b.l) : b.blocs ? texteBlocs(b.blocs) : b.items ? b.items.map(texteBlocs).join(" ") : b.head ? [...b.head, ...b.rows.flat()].map(texteNu).join(" ") : "").filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

// --- Une page ---------------------------------------------------------------------------------------------------------
// lirePage(id, texte) -> { id, titre, resume, groupe, ordre, alias, retours, blocs, sources, liens, encadres, sections, erreurs }
//   sources : [{ ref, chemin, debut, fin, url, ligne }] sans doublon, dans l'ordre du texte (leur rang est leur numéro).
//   liens : [{ sorte: "page" | "sujet" | "fiche" | "web" | "fichier", cible, section, ligne }]
//   encadres : [{ id, sorte, texte, sources, ligne }] ; sections : [{ id, titre, n }] (titres ## et ###).
function lirePage(id, texte) {
	const erreurs = [];
	const err = (m, ligne) => erreurs.push({ page: id, ligne: ligne || 0, message: m });
	const { champs, inconnues, lignes, debut } = lireEntete(texte);
	if (!NOM_PAGE.test(id)) err(tr`nom de fichier « ${id}.md » : a-z, 0-9 et des tirets simples (c'est la ref de la page)`);
	if (String(texte).length > MAX_CARACTERES) err(tr`${String(texte).length} caractères, ${MAX_CARACTERES} au plus : découper la page`);
	for (const k of inconnues) err(tr`en-tête : clé inconnue « ${k} » (connues : titre, resume, groupe, ordre, alias, retours)`, 1);
	let blocs = lireBlocs(lignes.slice(debut).map((l, i) => [l, debut + i + 1]));
	// Le premier titre # donne le nom de la page s'il manque à l'en-tête ; il n'est pas répété dans le texte.
	let titre = champs.titre || "";
	if (blocs[0] && blocs[0].t === "titre" && blocs[0].n === 1) { titre = titre || texteNu(blocs[0].l); blocs = blocs.slice(1); }
	if (!titre.trim()) { err(tr("titre manquant (« titre: » dans l'en-tête, ou une première ligne « # Titre »)")); titre = id; }
	if (champs.ordre !== undefined && !/^-?\d{1,6}$/.test(champs.ordre)) err(tr`en-tête : ordre « ${champs.ordre} » : un nombre entier attendu`, 1);
	const sources = [], parRef = new Map(), liens = [], encadres = [], sections = [], vus = new Set();
	const noter = (s, ligne) => { if (!parRef.has(s.ref)) { parRef.set(s.ref, sources.length); sources.push({ ...s, ligne }); } };
	parcourir(blocs, (x, ligne) => {
		if (x.t === "src") for (const s of x.sources) { if (s.s) noter(s.s, ligne); else err(tr`citation illisible « ${s.brut.slice(0, 80)} » : ^[chemin/depuis/la/racine.ext:12-40] attendu`, ligne); }
		else if (x.t === "wiki") { const [c, sec] = x.cible.split("#"); liens.push({ sorte: "sujet", cible: c.trim(), section: sec || "", ligne }); }
		else if (x.t === "lien") {
			const h = x.href, m = h.match(/^(?:\.\/)?([^/#?]+)\.md(?:#(.*))?$/);
			if (m) liens.push({ sorte: "page", cible: decodeURIComponentSur(m[1]), section: m[2] || "", ligne });
			else if (h.startsWith("#")) liens.push({ sorte: h.includes("--") || !/^[\w-]+$/.test(h.slice(1)) ? "fiche" : "ancre", cible: h.slice(1), section: "", ligne });
			else if (/^https:\/\//.test(h)) liens.push({ sorte: "web", cible: h, section: "", ligne });
			else liens.push({ sorte: "fichier", cible: h, section: "", ligne });
		}
	});
	for (const b of blocs) {
		if (b.t === "titre") {
			const t = texteNu(b.l).trim(); let s = slug(t);
			for (let k = 2; vus.has(s); k++) s = slug(t) + "-" + k;
			vus.add(s); b.id = s; if (b.n <= 3) sections.push({ id: s, titre: t, n: b.n });
		}
	}
	const chercher = l => l.forEach(b => {
		if (b.t === "encadre") {
			if (b.inconnue) err(tr`encadré « ${b.inconnue} » inconnu : CONTRADICTION, QUESTION ou NOTE`, b.ligne);
			const refs = []; parcourir(b.blocs, x => { if (x.t === "src") for (const s of x.sources) if (s.s && !refs.includes(s.s.ref)) refs.push(s.s.ref); });
			const e = { id: b.id, sorte: b.sorte, texte: texteBlocs(b.blocs), sources: refs, ligne: b.ligne };
			if (b.sorte !== "note") {
				if (!NOM_PAGE.test(b.id)) err(tr`encadré : un nom court est attendu après [!${b.sorte.toUpperCase()}] (a-z, 0-9, tirets), par ex. « > [!CONTRADICTION] duree-session » : c'est la ref de la réponse de l'équipe`, b.ligne);
				else if (encadres.some(x => x.id === b.id)) err(tr`encadré « ${b.id} » en double dans la page`, b.ligne);
				if (!e.texte) err(tr`encadré « ${b.id} » vide`, b.ligne);
				encadres.push(e);
			}
		}
		if (b.blocs) chercher(b.blocs);
		if (b.items) b.items.forEach(chercher);
	});
	chercher(blocs);
	return { id, titre: titre.trim().slice(0, 160), resume: (champs.resume || "").slice(0, 400), groupe: champs.groupe || "", ordre: Number(champs.ordre ?? 1000) || 0, alias: champs.alias, retours: champs.retours, blocs, sources, liens, encadres, sections, erreurs };
}
function decodeURIComponentSur(s) { try { return decodeURIComponent(s); } catch { return s; } }

// Ordre des pages : « ordre », puis le titre. Les groupes suivent l'ordre de leur première page.
const trierPages = pages => pages.sort((a, b) => a.ordre - b.ordre || a.titre.localeCompare(b.titre) || a.id.localeCompare(b.id));
// Sujet -> page, par id, titre ou alias (mêmes règles que les ancres : sans accents ni casse).
function indexSujets(pages) {
	const m = new Map();
	for (const p of pages) m.set(slug(p.id), p);
	for (const p of pages) for (const n of [p.titre, ...p.alias]) if (!m.has(slug(n))) m.set(slug(n), p);
	return m;
}

// --- Santé de l'ensemble ----------------------------------------------------------------------------------------------
// examiner(pages) -> { erreurs, avertissements, sujets, mentions, termes, entrants }
//   erreurs, avertissements : [{ code, page, ligne, message }] ; sujets : [{ nom, pages: [ids] }], liens [[…]] sans page ;
//   mentions : [{ page, vers }], une page qui en nomme une autre sans lien ; termes : [{ nom, pages }], des noms de code
//   cités par trois pages ou plus et par aucun titre ; entrants : Map id -> Set des pages qui y mènent.
function examiner(pages) {
	const erreurs = [], avertissements = [];
	const err = (code, page, ligne, message) => erreurs.push({ code, page, ligne, message }), warn = (code, page, ligne, message) => avertissements.push({ code, page, ligne, message });
	if (pages.length > MAX_PAGES) err("trop-de-pages", "", 0, tr`${pages.length} pages, ${MAX_PAGES} au plus`);
	const parId = new Map(pages.map(p => [p.id, p])), sujetsPage = indexSujets(pages), entrants = new Map(pages.map(p => [p.id, new Set()])), sujets = new Map();
	const noms = new Map();
	for (const p of pages) for (const n of [p.titre, ...p.alias]) { const k = slug(n); if (noms.has(k) && noms.get(k) !== p.id) warn("nom-double", p.id, 1, tr`« ${n} » désigne aussi la page « ${noms.get(k)} » : un lien [[${n}]] mène à la première`); else noms.set(k, p.id); }
	for (const p of pages) {
		for (const e of p.erreurs) err("forme", p.id, e.ligne, e.message);
		const sortants = new Set();
		for (const l of p.liens) {
			const cible = l.sorte === "page" ? parId.get(l.cible) : l.sorte === "sujet" ? sujetsPage.get(slug(l.cible)) : null;
			if (l.sorte === "page" && !cible) err("lien", p.id, l.ligne, tr`lien vers « ${l.cible}.md », page inconnue (un sujet encore à écrire : [[${l.cible}]])`);
			else if (l.sorte === "sujet" && !cible) { const k = slug(l.cible); if (!sujets.has(k)) sujets.set(k, { nom: l.cible, pages: [] }); if (!sujets.get(k).pages.includes(p.id)) sujets.get(k).pages.push(p.id); }
			else if (l.sorte === "fichier") warn("lien", p.id, l.ligne, tr`lien vers « ${l.cible.slice(0, 80)} » : un fichier du dépôt se cite par ^[chemin:lignes] ; le Wiki ne sert que la page`);
			else if (l.sorte === "ancre" && !p.sections.some(s => s.id === l.cible)) l.sorte = "fiche";   // un onglet du Wiki : build.js vérifie l'ancre
			if (cible) {
				if (l.section && !cible.sections.some(s => s.id === slug(l.section))) err("lien", p.id, l.ligne, tr`lien vers « ${cible.id}.md#${l.section} » : section inconnue`);
				if (cible !== p) { sortants.add(cible.id); entrants.get(cible.id).add(p.id); }
			}
		}
		p.sortants = [...sortants];
	}
	for (const [i, p] of pages.entries()) {
		if (i && !entrants.get(p.id).size) warn("orpheline", p.id, 0, tr("aucune autre page n'y mène : l'ajouter à la vue d'ensemble, ou aux pages qui en parlent"));
		if (pages.length > 1 && !p.sortants.length) warn("sans-lien", p.id, 0, tr("aucun lien vers une autre page"));
		if (!p.sources.length) warn("sans-source", p.id, 0, tr("aucune source citée : rien ne permet de vérifier la page"));
		else {
			// Une partie entière sans citation : de la prose que personne ne peut vérifier.
			let titre = "", ligne = 0, texte = 0, cite = false;
			const clore = () => { if (texte > 250 && !cite) warn("partie-sans-source", p.id, ligne, titre ? tr`« ${titre} » : aucune source dans cette partie` : tr("début de la page : aucune source")); };
			for (const b of p.blocs) {
				if (b.t === "titre" && b.n <= 3) { clore(); titre = texteNu(b.l); ligne = b.ligne; texte = 0; cite = false; continue; }
				if (b.t !== "code") texte += texteBlocs([b]).length;
				parcourir([b], x => { if (x.t === "src") cite = true; });
				if (!ligne) ligne = b.ligne;
			}
			if (i) clore();
		}
		if (texteBlocs(p.blocs).length < 300) warn("ebauche", p.id, 0, tr("moins de 300 caractères : une ébauche, à compléter ou à fondre dans une autre page"));
		for (const e of p.encadres) if (e.sorte === "contradiction" && e.sources.length < 2) warn("contradiction", p.id, e.ligne, tr`contradiction « ${e.id} » : citer les deux sources qui se contredisent`);
	}
	// Une page qui en nomme une autre, sans lien : le lien manque.
	const mentions = [], termes = new Map(), norme = t => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
	for (const p of pages) {
		const texte = " " + norme(texteBlocs(p.blocs)).replace(/[^a-z0-9]+/g, " ") + " ";
		for (const q of pages) if (q !== p && !p.sortants.includes(q.id) && [q.titre, ...q.alias].some(n => slug(n).length >= 5 && texte.includes(" " + slug(n).replace(/-/g, " ") + " "))) mentions.push({ page: p.id, vers: q.id });
		const vus = new Set();
		parcourir(p.blocs, x => { if (x.t === "code" && /^[\w./:-]{4,60}$/.test(x.v)) vus.add(x.v); });
		for (const v of vus) { if (!termes.has(v)) termes.set(v, []); termes.get(v).push(p.id); }
	}
	return {
		erreurs, avertissements, entrants, mentions,
		sujets: [...sujets.values()].sort((a, b) => b.pages.length - a.pages.length || a.nom.localeCompare(b.nom)),
		termes: [...termes].filter(([v, l]) => l.length >= 3 && !sujetsPage.has(slug(v))).map(([nom, l]) => ({ nom, pages: l })).sort((a, b) => b.pages.length - a.pages.length).slice(0, 10),
	};
}

module.exports = { lirePage, lireSource, lireLigne, lireBlocs, lireEntete, texteNu, texteBlocs, parcourir, trierPages, indexSujets, examiner, NOM_PAGE, MAX_PAGES, MAX_CARACTERES };
