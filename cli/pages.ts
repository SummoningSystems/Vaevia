// CLI « vaevia » : pages rédigées du Wiki, le « guide » (29/12/2026). Des fichiers Markdown du dépôt du projet, commités
// avec le code qu'ils expliquent ; format et contrôles : site/pages.js, partagés avec build.js.
//   vaevia pages check [--json]          contrôle, sans rien écrire : liens, sources, pages périmées, sujets sans page
//   vaevia pages sources <page>          chaque phrase en face des lignes qu'elle cite, pour la relire
//   vaevia pages seal [page…] [--all]    note l'empreinte du code cité : « relue contre ce code »
// Activées par « publier.pages » de .outil.json : un dossier (« docs/wiki »), ou { "dossier", "onglet", "titre",
// "source_url" }. Sans cette clé, rien n'est lu ni publié : c'est le réglage d'un projet sensible.
// « vaevia publish » les ajoute à data.json après l'exporteur, quel que soit son langage (attacherPages).
// Page périmée : <dossier>/.sources.json garde, pour chaque page vérifiée, l'empreinte des lignes citées, la date et le
// commit. Le même bloc retrouvé ailleurs dans le fichier : « déplacée », les numéros suivent. Un bloc différent :
// « changée », la page porte un bandeau jusqu'à sa relecture. Le Wiki reçoit chemins et numéros de lignes, jamais le code.
import { tr } from "./langue.ts";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { CODES, erreur, usage, chargerConfig, lireFichierConfig, emettre, coupe, programmeGit, envEnfant, lienSurLeChemin, MESSAGE_LIEN } from "./commun.ts";
import type { Contexte, Commande } from "./commun.ts";

export type Source = { ref: string; chemin?: string; debut?: number; fin?: number; url?: string; ligne: number };
type Encadre = { id: string; sorte: "contradiction" | "question"; texte: string; sources: string[]; ligne: number };
export type Page = { id: string; titre: string; resume: string; groupe: string; ordre: number; alias: string[]; retours: string[]; sources: Source[]; encadres: Encadre[]; blocs: unknown[] };
export type Constat = { code: string; page: string; ligne: number; message: string };
type Examen = { erreurs: Constat[]; avertissements: Constat[]; sujets: { nom: string; pages: string[] }[]; mentions: { page: string; vers: string }[]; termes: { nom: string; pages: string[] }[] };
const site = createRequire(import.meta.url);
const regles = site("../site/pages.js") as { lirePage(id: string, t: string): Page; trierPages(p: Page[]): Page[]; examiner(p: Page[]): Examen; parcourir(b: unknown[], f: (x: { t: string; href?: string }, ligne: number, bloc: { t: string; lang?: string; v?: string }) => void): void; lireSource(s: string): Omit<Source, "ligne"> | null; texteNu(l: unknown[]): string };
const { schemaMermaid } = site("../site/pages-rendu.js") as { schemaMermaid(s: string): { image?: string; erreur?: string } };
const { slug } = site("../site/valider-notes.js") as { slug(s: string): string };

export const FICHIER_SCELLES = ".sources.json";
const MAX_IMAGE = 200 * 1024, MAX_SOURCE = 4 * 1024 * 1024, MAX_LIGNES = 60;
// Une partie de « pages sources » : ce qu'un agent lit d'un coup sans que son terminal coupe la sortie.
const MAX_PARTIE = 24000;
const MIME: Record<string, string> = { ".png": "png", ".jpg": "jpeg", ".jpeg": "jpeg", ".webp": "webp", ".gif": "gif", ".svg": "svg+xml" };
const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|vue|svelte|py|rb|php|go|rs|java|kt|cs|c|cc|cpp|cxx|h|hpp|qml|gd|lua|swift|dart|ex|exs|scala|sql|sh|ps1)$/i;

// --- Configuration ------------------------------------------------------------------------------------------------------
export type ConfigPages = { dossier: string; onglet: string; titre: string; source_url: string };
export function lireConfigPages(chemin: string, v: unknown): ConfigPages | null {
	if (v === undefined || v === null || v === false) return null;
	const o = (typeof v === "string" ? { dossier: v } : v) as Record<string, unknown>;
	const refus = (m: string) => erreur(`${chemin} : ${m}`);
	if (typeof o !== "object" || Array.isArray(o)) throw refus(tr("« publier.pages » : un dossier (ex. \"docs/wiki\"), ou un objet { \"dossier\", \"onglet\", \"titre\", \"source_url\" }"));
	for (const k of Object.keys(o)) if (!["dossier", "onglet", "titre", "source_url"].includes(k)) throw refus(tr`clé inconnue « publier.pages.${coupe(k, 40)} » (connues : dossier, onglet, titre, source_url)`);
	const d = o.dossier;
	if (typeof d !== "string" || !d.trim() || d.length > 300 || /[\u0000-\u001f\u007f]/.test(d) || path.isAbsolute(d) || d.split(/[\\/]/).includes("..")) throw refus(tr("« publier.pages.dossier » : un dossier du dépôt, relatif à .outil.json (ex. \"docs/wiki\")"));
	const onglet = o.onglet ?? "guide", titre = o.titre ?? tr("Comprendre"), url = o.source_url ?? "";
	if (typeof onglet !== "string" || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(onglet)) throw refus(tr("« publier.pages.onglet » : a-z, 0-9 et des tirets simples"));
	if (typeof titre !== "string" || !titre.trim() || titre.length > 60) throw refus(tr("« publier.pages.titre » : un texte de 60 caractères au plus"));
	if (typeof url !== "string" || (url && (!/^https:\/\/[^\s"'<>]+$/.test(url) || !url.includes("{chemin}")))) throw refus(tr("« publier.pages.source_url » : une adresse https:// qui contient {chemin} (et {commit}, {debut}, {fin} au besoin)"));
	return { dossier: d.replace(/\\/g, "/").replace(/\/+$/, ""), onglet, titre, source_url: url };
}

// --- Lecture ------------------------------------------------------------------------------------------------------------
type Scelle = { le: string; commit?: string; sources: Record<string, string> };
type Scelles = Record<string, Scelle>;
export type EtatSource = "ok" | "changee" | "absente" | "deplacee" | "non-scellee";
export type PageLue = Page & { texte: string; fichier: string; etats: Map<string, { etat: EtatSource; vers?: string }>; scelle?: Scelle; perimee: boolean };
export type Etat = { racine: string; conf: ConfigPages; pages: PageLue[]; examen: Examen; scelles: Scelles };

const normaliser = (l: string) => l.trim();
const hacher = (lignes: string[]) => createHash("sha256").update(lignes.map(normaliser).join("\n")).digest("hex").slice(0, 16);

export function etatPages(racine: string, conf: ConfigPages): Etat {
	const dossier = path.join(racine, conf.dossier), lien = lienSurLeChemin(racine, dossier);
	if (lien) throw erreur(MESSAGE_LIEN(lien));
	if (!fs.existsSync(dossier) || !fs.statSync(dossier).isDirectory()) throw erreur(tr`publier.pages : dossier introuvable : ${conf.dossier}`, { code: "pages_absentes" });
	const fSceau = path.join(dossier, FICHIER_SCELLES);
	let scelles: Scelles = {};
	if (fs.existsSync(fSceau)) {
		try { const o = JSON.parse(fs.readFileSync(fSceau, "utf8")); scelles = Object.assign(Object.create(null), o && typeof o.pages === "object" ? o.pages : {}); }
		catch (e) { throw erreur(tr`${conf.dossier}/${FICHIER_SCELLES} : JSON illisible (${(e as Error).message}) ; après un conflit de fusion, le supprimer puis relire et sceller les pages`); }
	}
	const pages: PageLue[] = [];
	// README.md s'adresse à qui ouvre le dossier dans le dépôt : ce n'est pas une page.
	for (const f of fs.readdirSync(dossier, { withFileTypes: true }).filter(f => f.isFile() && f.name.endsWith(".md") && f.name.toLowerCase() !== "readme.md").sort((a, b) => a.name < b.name ? -1 : 1)) {
		const texte = fs.readFileSync(path.join(dossier, f.name), "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
		pages.push({ ...regles.lirePage(f.name.slice(0, -3), texte), texte, fichier: `${conf.dossier}/${f.name}`, etats: new Map(), perimee: false });
	}
	if (!pages.length) throw erreur(tr`publier.pages : aucune page .md dans ${conf.dossier} (METHODE § 4, « Pages rédigées »)`, { code: "pages_absentes" });
	regles.trierPages(pages);
	const examen = regles.examiner(pages);
	const contenus = new Map<string, string[] | "dossier" | null>();
	const contenu = (c: string) => {
		if (contenus.has(c)) return contenus.get(c)!;
		let r: string[] | "dossier" | null = null;
		const p = path.join(racine, c);
		if (!lienSurLeChemin(racine, p) && casse(racine, c)) { const st = fs.statSync(p); r = st.isDirectory() ? "dossier" : st.isFile() && st.size <= MAX_SOURCE ? fs.readFileSync(p, "utf8").split(/\r?\n/) : null; }
		contenus.set(c, r); return r;
	};
	for (const p of pages) {
		const s = p.scelle = Object.hasOwn(scelles, p.id) && scelles[p.id]?.sources ? scelles[p.id] : undefined;
		for (const x of p.sources) {
			if (!x.chemin) { p.etats.set(x.ref, { etat: "ok" }); continue; }
			const c = contenu(x.chemin), garde = s && Object.hasOwn(s.sources, x.ref) ? s.sources[x.ref] : "";
			const err = (m: string) => examen.erreurs.push({ code: "source", page: p.id, ligne: x.ligne, message: m });
			if (!c) { p.etats.set(x.ref, { etat: "absente" }); if (!garde) err(tr`source « ${x.ref} » : fichier introuvable dans le dépôt`); continue; }
			if (c === "dossier") { if (x.debut) err(tr`source « ${x.ref} » : un dossier n'a pas de lignes`); p.etats.set(x.ref, { etat: garde ? "ok" : "non-scellee" }); continue; }
			const hors = x.fin !== undefined && x.fin > c.length;
			if (!garde) { p.etats.set(x.ref, { etat: "non-scellee" }); if (hors) err(tr`source « ${x.ref} » : le fichier n'a que ${c.length} lignes`); continue; }
			const bloc = x.debut === undefined ? c : hors ? null : c.slice(x.debut - 1, x.fin);
			if (bloc && hacher(bloc) === garde) { p.etats.set(x.ref, { etat: "ok" }); continue; }
			const vers = x.debut === undefined ? null : retrouver(c, x.fin! - x.debut + 1, x.debut, garde);
			p.etats.set(x.ref, vers ? { etat: "deplacee", vers: `${x.chemin}:${vers}${x.fin! > x.debut! ? "-" + (vers + x.fin! - x.debut!) : ""}` } : { etat: "changee" });
		}
		p.perimee = [...p.etats.values()].some(e => e.etat === "changee" || e.etat === "absente") && !!s;
		// Un schéma que le Wiki ne saura pas dessiner se voit ici, avant de publier.
		for (const b of p.blocs as { t: string; lang?: string; v?: string; ligne: number }[]) if (b.t === "code" && b.lang === "mermaid") { const r = schemaMermaid(b.v || ""); if (r.erreur) examen.avertissements.push({ code: "schema", page: p.id, ligne: b.ligne, message: tr`schéma non dessiné, laissé en texte : ${r.erreur}` }); }
	}
	return { racine, conf, pages, examen, scelles };
}
// Le chemin existe-t-il avec cette casse ? Sous Windows et macOS, « Src/a.ts » trouve « src/a.ts » ; le lien du dépôt en ligne, non.
function casse(racine: string, chemin: string): boolean {
	let d = racine;
	for (const m of chemin.split("/")) { try { if (!fs.readdirSync(d).includes(m)) return false; } catch { return false; } d = path.join(d, m); }
	return true;
}
// Première ligne du même bloc ailleurs dans le fichier, la plus proche ; un bloc de quelques signes (« } ») ne prouve rien.
function retrouver(lignes: string[], n: number, debut: number, h: string): number | null {
	let mieux: number | null = null;
	for (let i = 0; i + n <= lignes.length; i++) {
		if (mieux !== null && Math.abs(i + 1 - debut) >= Math.abs(mieux - debut)) continue;
		const bloc = lignes.slice(i, i + n);
		if (hacher(bloc) === h && bloc.join("").replace(/\s/g, "").length >= 12) mieux = i + 1;
	}
	return mieux;
}
// Passages d'une page : le texte qui précède chaque citation (depuis la citation d'avant), et ses sources. Une citation
// seule sur sa ligne (sous un tableau ou une liste) porte sur ce qui est au-dessus : c'est ce texte qui est montré.
function passages(p: PageLue): { ligne: number; texte: string; sources: string[] }[] {
	const o: { ligne: number; texte: string; sources: string[] }[] = [];
	type Morceau = { t: string; sources?: { s: { ref: string } | null }[] };
	type Bloc = { ligne: number; l?: Morceau[]; blocs?: Bloc[]; items?: Bloc[][]; head?: Morceau[][]; rows?: Morceau[][][] };
	let dessus = "";
	const plat = (b: Bloc): string => b.l ? regles.texteNu(b.l) : b.blocs ? b.blocs.map(plat).join(" ") : b.items ? b.items.map(x => "- " + x.map(plat).join(" ")).join(" ") : b.rows ? b.rows.map(r => r.map(x => regles.texteNu(x)).join(" : ")).join(" | ") : "";
	const suite = (l: Morceau[], ligne: number, avant = "") => { let d = 0; l.forEach((x, i) => { if (x.t !== "src") return; o.push({ ligne, texte: coupe((avant + regles.texteNu(l.slice(d, i))).replace(/\s+/g, " ").trim() || (dessus && tr`(au-dessus) ${dessus}`), 1200), sources: (x.sources || []).flatMap(s => s.s ? [s.s.ref] : []) }); d = i + 1; }); };
	const aller = (bs: Bloc[]) => { for (const b of bs) { if (b.l) suite(b.l, b.ligne); if (b.blocs) aller(b.blocs); b.items?.forEach(aller); b.rows?.forEach(r => r.forEach((c, i) => suite(c, b.ligne, i ? regles.texteNu(r[0]) + " : " : ""))); dessus = plat(b).replace(/\s+/g, " ").trim() || dessus; } };
	aller(p.blocs as Bloc[]);
	return o;
}
// Texte d'une page, ses citations déplacées réécrites avec les numéros d'aujourd'hui.
function texteAJour(p: PageLue): string {
	const vers = new Map([...p.etats].filter(([, e]) => e.vers).map(([r, e]) => [r, e.vers!]));
	if (!vers.size) return p.texte;
	return p.texte.replace(/\^\[((?:[^[\]]|\[[^[\]]*\])*)\]/g, (tout, dedans: string) => {
		const l = dedans.split(";").map(x => { const s = regles.lireSource(x); return s && vers.has(s.ref) ? vers.get(s.ref)! : x.trim(); });
		return l.join("; ") === dedans.split(";").map(x => x.trim()).join("; ") ? tout : `^[${l.join("; ")}]`;
	});
}

// --- Vers data.json --------------------------------------------------------------------------------------------------------
export type BilanPages = { dossier: string; pages: number; perimees: string[]; non_scellees: string[]; a_ecrire: string[] };
const ligneConstat = (e: Etat, c: Constat) => `${c.page ? `${e.conf.dossier}/${c.page}.md${c.ligne ? ":" + c.ligne : ""} : ` : ""}${c.message}`;
export function attacherPages(ctx: Contexte, racine: string, conf: ConfigPages, data: Record<string, unknown>): BilanPages {
	const e = etatPages(racine, conf);
	if (e.examen.erreurs.length) throw erreur(tr`pages rédigées : ${e.examen.erreurs.length} erreur(s), rien n'a été envoyé (« vaevia pages check ») :\n  ${e.examen.erreurs.slice(0, 20).map(c => ligneConstat(e, c)).join("\n  ")}`, { code: "pages_erreurs", erreurs: e.examen.erreurs });
	const tabs = Array.isArray(data.tabs) ? data.tabs as Record<string, unknown>[] : [];
	if (tabs.some(t => t && t.id === conf.onglet)) throw erreur(tr`pages rédigées : l'exporteur écrit déjà un onglet « ${conf.onglet} » ; choisir un autre id par « publier.pages.onglet »`);
	const groupes = new Map<string, Record<string, unknown>[]>();
	for (const p of e.pages) {
		const page = texteAJour(p), g = p.groupe || tr("Vue d'ensemble");
		const sources = p.sources.map(s => {
			const x = p.etats.get(s.ref)!, r = x.vers ? { ...s, ...regles.lireSource(x.vers)! } : s;
			// Le lien mène au code vérifié : le commit du sceau, ou celui d'aujourd'hui pour une page jamais scellée.
			const url = conf.source_url && s.chemin ? lienSource(conf.source_url, s, p.scelle?.commit || "HEAD") : "";
			return { ref: r.ref, ...(x.etat !== "ok" ? { etat: x.etat } : {}), ...(url ? { url } : {}) };
		});
		const images: Record<string, string> = {};
		regles.parcourir(p.blocs, (x, ligne) => { if (x.t === "img" && x.href && !/^data:/.test(x.href)) { const u = lireImage(e, x.href); if (u) images[x.href] = u; else ctx.stderr(tr`attention : ${p.fichier}:${ligne} : image « ${coupe(x.href, 80)} » absente, hors du dépôt, d'un format inconnu ou de plus de 200 Kio`); } });
		if (!groupes.has(g)) groupes.set(g, []);
		groupes.get(g)!.push({ id: p.id, kind: "guide", name: p.titre, ...(p.resume ? { subtitle: p.resume } : {}), origine: "agent", page, sources,
			...(p.scelle ? { verifie: { date: p.scelle.le, ...(p.scelle.commit ? { commit: p.scelle.commit } : {}) } } : {}), ...(Object.keys(images).length ? { images } : {}) });
	}
	const sections = [...groupes].map(([title, items]) => ({ id: slug(title), title, items }));
	data.kinds = { guide: tr("Page"), ...(data.kinds && typeof data.kinds === "object" && !Array.isArray(data.kinds) ? data.kinds : {}) };
	data.tabs = [{ id: conf.onglet, label: conf.titre, pages: true, suivi: false, sections }, ...tabs];
	const perimees = e.pages.filter(p => p.perimee).map(p => p.id), non = e.pages.filter(p => !p.scelle).map(p => p.id);
	if (non.length) ctx.stderr(tr`attention : ${non.length} page(s) jamais vérifiée(s) contre le code (vaevia pages seal, après relecture) : ${non.join(", ")}`);
	return { dossier: conf.dossier, pages: e.pages.length, perimees, non_scellees: non, a_ecrire: e.examen.sujets.map(s => s.nom) };
}
function lienSource(modele: string, s: Source, commit: string): string {
	const c = s.chemin!.split("/").map(encodeURIComponent).join("/");
	// Sans lignes : la partie « #L… » du modèle disparaît.
	return (s.debut === undefined ? modele.replace(/#.*$/, "") : modele).replaceAll("{chemin}", c).replaceAll("{commit}", encodeURIComponent(commit)).replaceAll("{debut}", String(s.debut ?? "")).replaceAll("{fin}", String(s.fin ?? ""));
}
// Image d'une page : relative à la page, dans le dépôt, un format d'image, 200 Kio au plus.
function lireImage(e: Etat, href: string): string {
	let rel: string; try { rel = decodeURIComponent(href); } catch { return ""; }
	const f = path.resolve(e.racine, e.conf.dossier, rel), mime = MIME[path.extname(f).toLowerCase()];
	if (!mime || lienSurLeChemin(e.racine, f)) return "";
	try { const st = fs.statSync(f); return st.isFile() && st.size <= MAX_IMAGE ? `data:image/${mime};base64,${fs.readFileSync(f).toString("base64")}` : ""; } catch { return ""; }
}

// --- Commandes -------------------------------------------------------------------------------------------------------------
const git = (ctx: Contexte, racine: string, args: string[]): string | null => {
	try { return execFileSync(programmeGit(ctx.env), ["-c", "core.quotePath=false", ...args], { cwd: racine, env: envEnfant(ctx.env), encoding: "utf8", windowsHide: true, maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }); } catch { return null; }
};
// Fichiers suivis par Git et inchangés depuis HEAD, relatifs à la racine.
function fichiersDuCommit(ctx: Contexte, racine: string): Set<string> {
	const liste = (args: string[]) => (git(ctx, racine, args) || "").split("\0").filter(Boolean);
	const changes = new Set(liste(["diff", "--name-only", "--relative", "-z", "HEAD"]));
	return new Set(liste(["ls-files", "-z"]).filter(f => !changes.has(f)));
}
// Dossiers de code dont aucun fichier n'est cité : ce que le guide n'explique pas encore. Sans Git : rien.
function dossiersNonCites(ctx: Contexte, e: Etat): { dossier: string; fichiers: number }[] {
	const l = (git(ctx, e.racine, ["ls-files", "-z", "--", "."]) || "").split("\0").filter(f => CODE.test(f) && !/(^|\/)(tests?|spec|__tests__|vendor|node_modules|third_party|3rdparty|addons)\//i.test(f));
	const dossierDe = (f: string) => f.split("/").slice(0, -1).slice(0, 3).join("/") || ".";
	const n = new Map<string, number>(), cites = new Set<string>();
	for (const f of l) n.set(dossierDe(f), (n.get(dossierDe(f)) || 0) + 1);
	for (const p of e.pages) for (const s of p.sources) if (s.chemin) { cites.add(dossierDe(s.chemin)); for (const d of n.keys()) if (d === s.chemin) cites.add(d); }
	return [...n].filter(([d, c]) => c >= 2 && !cites.has(d)).map(([dossier, fichiers]) => ({ dossier, fichiers })).sort((a, b) => b.fichiers - a.fichiers).slice(0, 15);
}
function ouvrir(ctx: Contexte): Etat {
	const cfg = chargerConfig(ctx), v = lireFichierConfig(cfg.chemin).publier;
	const conf = lireConfigPages(cfg.chemin, v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>).pages : undefined);
	if (!conf) throw erreur(tr`pas de pages rédigées dans ce projet : « publier.pages » manque dans ${cfg.chemin}. Les activer (METHODE § 4, « Pages rédigées ») : "publier": { …, "pages": "docs/wiki" }`, { code: "sans_pages" });
	return etatPages(path.dirname(cfg.chemin), conf);
}

export const COMMANDES_PAGES: Commande[] = [
	{
		nom: "pages verifier", usage: "vaevia pages check [--json]",
		resume: "contrôle les pages rédigées sans rien écrire : liens cassés, sources disparues, pages dont le code a changé, contradictions, sujets sans page",
		detail: "Pages : les .md du dossier « publier.pages » de .outil.json (METHODE § 4, « Pages rédigées »). Erreurs (sortie 1, « vaevia publish » refuserait) : fichier ou lignes cités introuvables, lien vers une page inconnue, titre ou citation illisible. " +
			"À relire : le code cité a changé depuis « vaevia pages seal » ; relire la page, la corriger, puis la sceller. Lignes déplacées : les numéros suivent seuls. " +
			"À signaler : pages sans source ou sans lien, sujets [[…]] sans page, pages qui en nomment une autre sans lien, dossiers de code que rien ne cite.",
		exemple: "vaevia pages check --json",
		options: {}, positionnels: [0, 0],
		faire: async (ctx) => {
			const e = ouvrir(ctx), non = dossiersNonCites(ctx, e), x = e.examen;
			const relire = e.pages.filter(p => p.perimee).map(p => ({ page: p.id, verifiee: p.scelle!.le, commit: p.scelle!.commit || "", sources: [...p.etats].filter(([, s]) => s.etat === "changee" || s.etat === "absente").map(([ref, s]) => ({ ref, etat: s.etat })) }));
			const nonScellees = e.pages.filter(p => [...p.etats.values()].some(s => s.etat === "non-scellee")).map(p => p.id), deplacees = e.pages.flatMap(p => [...p.etats].filter(([, s]) => s.vers).map(([ref, s]) => ({ page: p.id, ref, vers: s.vers })));
			const aTrancher = e.pages.flatMap(p => p.encadres.map(c => ({ page: p.id, sorte: c.sorte, id: c.id, texte: c.texte })));
			const bloc = (titre: string, l: string[]) => l.length ? [`${titre} (${l.length})`, ...l.slice(0, 40).map(s => "  " + s), ...(l.length > 40 ? [tr`  … et ${l.length - 40} autres (--json)`] : [])] : [];
			emettre(ctx, { dossier: e.conf.dossier, pages: e.pages.map(p => ({ id: p.id, titre: p.titre, groupe: p.groupe, sources: p.sources.length, verifiee: p.scelle?.le || "", retours: p.retours })), erreurs: x.erreurs, a_relire: relire, non_scellees: nonScellees, deplacees, a_trancher: aTrancher, avertissements: x.avertissements, sujets_sans_page: x.sujets, mentions_sans_lien: x.mentions, termes_sans_page: x.termes, dossiers_non_cites: non }, [
				tr`${e.pages.length} page(s) dans ${e.conf.dossier} : ${x.erreurs.length} erreur(s), ${relire.length} à relire, ${nonScellees.length} à sceller, ${aTrancher.length} point(s) à trancher par l'équipe`,
				...bloc(tr("Erreurs"), x.erreurs.map(c => ligneConstat(e, c))),
				...bloc(tr("À relire : le code cité a changé"), relire.map(r => `${r.page} : ${r.sources.map(s => `${s.ref}${s.etat === "absente" ? tr(" (disparue)") : ""}`).join(", ")}`)),
				...bloc(tr("À sceller après relecture (vaevia pages seal)"), nonScellees),
				...bloc(tr("Lignes déplacées, suivies seules"), deplacees.map(d => `${d.page} : ${d.ref} → ${d.vers}`)),
				...bloc(tr("À signaler"), x.avertissements.map(c => ligneConstat(e, c))),
				...bloc(tr("Sujets nommés, sans page"), x.sujets.map(s => `${s.nom} : ${s.pages.join(", ")}`)),
				...bloc(tr("Pages nommées sans lien"), x.mentions.map(m => `${m.page} → ${m.vers}`)),
				...bloc(tr("Noms de code cités par trois pages ou plus, sans page"), x.termes.map(t => `${t.nom} : ${t.pages.join(", ")}`)),
				...bloc(tr("Dossiers de code que rien ne cite"), non.map(d => tr`${d.dossier} (${d.fichiers} fichiers)`)),
			]);
			return x.erreurs.length ? CODES.erreur : CODES.ok;
		},
	},
	{
		nom: "pages sources", usage: "vaevia pages sources <page> [--part N] [--json]",
		resume: "met chaque phrase d'une page rédigée en face des lignes de code qu'elle cite, pour la relire avant de la sceller",
		detail: "« vaevia pages check » voit qu'une source existe, pas qu'elle dit ce que la page affirme : c'est cette relecture qui le dit. Pour chaque citation : la phrase, puis les lignes citées, telles qu'elles sont aujourd'hui (60 au plus par citation), et leur état depuis le dernier sceau. Une longue page sort en parties, chacune assez courte pour être lue en entier : la dernière ligne donne la commande de la suite. Lecture seule.",
		exemple: "vaevia pages sources sessions\n  vaevia pages sources sessions --part 2",
		options: { partie: "valeur" }, positionnels: [1, 1],
		faire: async (ctx, pos, opt) => {
			const e = ouvrir(ctx), n = pos[0].replace(/\.md$/, ""), p = e.pages.find(x => x.id === n);
			if (!p) throw usage(tr`page inconnue : « ${coupe(n, 60)} » (${e.pages.map(x => x.id).join(", ")})`);
			const l = passages(p).map(x => ({ ...x, sources: x.sources.map(ref => {
				const s = p.sources.find(y => y.ref === ref)!, etat = p.etats.get(ref)!, r = etat.vers ? regles.lireSource(etat.vers)! : s;
				const f = r.chemin ? path.join(e.racine, r.chemin) : "", lignes = f && etat.etat !== "absente" && fs.statSync(f).isFile() ? fs.readFileSync(f, "utf8").split(/\r?\n/) : [];
				const debut = r.debut ?? 1, fin = Math.min(r.fin ?? lignes.length, lignes.length);
				return { ref: r.ref, etat: etat.etat, code: lignes.slice(debut - 1, Math.min(fin, debut - 1 + MAX_LIGNES)).map((t, i) => `${debut + i}\t${t.length > 240 ? t.slice(0, 239) + "…" : t}`), coupees: Math.max(0, fin - debut + 1 - MAX_LIGNES) };
			}) }));
			const bloc = (x: typeof l[number]) => ["", `${p.fichier}:${x.ligne}  ${x.texte}`, ...x.sources.flatMap(s => [
				`  ${s.ref}${s.etat === "changee" ? tr(" (changée depuis le sceau)") : s.etat === "absente" ? tr(" (disparue)") : ""}`, ...s.code.map(t => "    " + t), ...(s.coupees ? [tr`    … ${s.coupees} lignes de plus`] : [])])];
			// Parties : des passages entiers, jamais coupés. En JSON, tout, sauf si une partie est demandée.
			const parties: (typeof l)[] = [[]]; let taille = 0;
			for (const x of l) { const t = bloc(x).join("\n").length + 1; if (taille && taille + t > MAX_PARTIE) { parties.push([]); taille = 0; } parties.at(-1)!.push(x); taille += t; }
			const total = parties.length, no = opt.partie === undefined ? 1 : Number(opt.partie);
			if (!Number.isInteger(no) || no < 1 || no > total) throw usage(tr`--part : de 1 à ${total} pour cette page`);
			const vus = parties[no - 1], suivante = no < total ? `vaevia pages sources ${p.id} --part ${no + 1}` : "";
			emettre(ctx, { page: p.id, fichier: p.fichier, ...(opt.partie === undefined ? { passages: l } : { partie: no, parties: total, passages: vus }) }, !l.length ? [tr("aucune source citée dans cette page")] : [
				...(total > 1 ? [tr`partie ${no} sur ${total}`] : []), ...vus.flatMap(bloc).slice(total > 1 ? 0 : 1),
				...(suivante ? ["", tr`À suivre, avant de sceller : ${suivante}`] : [])]);
			return CODES.ok;
		},
	},
	{
		nom: "pages sceller", usage: "vaevia pages seal [<page> …] [--all] [--json]",
		resume: "note que des pages rédigées ont été relues contre le code d'aujourd'hui : empreinte des lignes citées, date et commit, dans <dossier>/.sources.json (à commiter)",
		detail: "Sans argument : les pages jamais scellées, les citations ajoutées et les lignes déplacées (numéros réécrits dans la page). Une page à relire se nomme (vaevia pages seal sessions), une fois relue contre le code et corrigée ; --all : toutes, si elles ont toutes été relues. " +
			"Relire : vaevia pages sources <page>. Sceller sans relire cache une page fausse : c'est le seul usage interdit. Une page en erreur n'est pas scellée (sortie 1). Aucune opération Git.",
		exemple: "vaevia pages seal\n  vaevia pages seal sessions",
		options: { tout: "drapeau" }, positionnels: [0, 200],
		faire: async (ctx, pos, opt) => {
			const e = ouvrir(ctx), noms = pos.map(n => n.replace(/\.md$/, ""));
			if (noms.length && opt.tout) throw usage(tr("des pages, ou --all, pas les deux"));
			for (const n of noms) if (!e.pages.some(p => p.id === n)) throw usage(tr`page inconnue : « ${coupe(n, 60)} » (${e.pages.map(p => p.id).join(", ")})`);
			const enErreur = new Set(e.examen.erreurs.map(c => c.page)), commit = (git(ctx, e.racine, ["rev-parse", "--short=10", "HEAD"]) || "").trim(), d = new Date();
			const jour = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");
			const scellees: string[] = [], refusees: string[] = [], aRelire: string[] = [], reecrites: string[] = [], suite: Scelles = {}, propres = commit ? fichiersDuCommit(ctx, e.racine) : new Set<string>(), sansCommit: string[] = [];
			for (const p of [...e.pages].sort((a, b) => a.id < b.id ? -1 : 1)) {
				const nommee = !!opt.tout || noms.includes(p.id), etats = [...p.etats.values()].map(s => s.etat);
				const voulue = nommee || (!noms.length && !p.perimee && etats.some(s => s === "non-scellee" || s === "deplacee"));
				// Page plus vieille que ses citations : une citation retirée n'a plus à être gardée.
				if (!voulue || enErreur.has(p.id)) { if (p.scelle) suite[p.id] = p.scelle; if (voulue) refusees.push(p.id); else if (p.perimee) aRelire.push(p.id); continue; }
				if (etats.includes("absente")) { refusees.push(p.id); e.examen.erreurs.push({ code: "source", page: p.id, ligne: 0, message: tr("cite une source disparue : corriger la page avant de la sceller") }); if (p.scelle) suite[p.id] = p.scelle; continue; }
				const texte = texteAJour(p);
				if (texte !== p.texte) {
					const f = path.join(e.racine, p.fichier), brut = fs.readFileSync(f, "utf8");
					fs.writeFileSync(f, brut.includes("\r\n") ? texte.replace(/\n/g, "\r\n") : texte); reecrites.push(p.id);
				}
				const sources: Record<string, string> = {};
				for (const s of regles.lirePage(p.id, texte).sources) if (s.chemin) {
					const f = path.join(e.racine, s.chemin);
					if (fs.statSync(f).isDirectory()) { sources[s.ref] = "dossier"; continue; }
					const l = fs.readFileSync(f, "utf8").split(/\r?\n/); sources[s.ref] = hacher(s.debut === undefined ? l : l.slice(s.debut - 1, s.fin));
				}
				// Le commit n'est noté que s'il contient le code relu : sinon le lien de la source mènerait à d'autres lignes.
				const duCommit = !!commit && Object.entries(sources).every(([r, h]) => h === "dossier" || propres.has(regles.lireSource(r)!.chemin!));
				if (commit && !duCommit) sansCommit.push(p.id);
				suite[p.id] = { le: jour, ...(duCommit ? { commit } : {}), sources }; scellees.push(p.id);
			}
			// Une page supprimée quitte le fichier ; l'ordre (pages, puis citations du texte) reste stable d'une fois sur l'autre.
			const f = path.join(e.racine, e.conf.dossier, FICHIER_SCELLES), json = JSON.stringify({ version: 1, pages: suite }, null, "\t") + "\n";
			if (!fs.existsSync(f) || fs.readFileSync(f, "utf8").replace(/\r\n/g, "\n") !== json) fs.writeFileSync(f, json);
			const lignes = e.examen.erreurs.filter(c => refusees.includes(c.page)).map(c => ligneConstat(e, c));
			emettre(ctx, { scellees, refusees, a_relire: aRelire, reecrites, sans_commit: sansCommit, fichier: `${e.conf.dossier}/${FICHIER_SCELLES}` }, [
				scellees.length ? tr`scellée(s) au ${jour}${commit ? ` (${commit})` : ""} : ${scellees.join(", ")}` : tr("rien à sceller"),
				...(reecrites.length ? [tr`numéros de ligne mis à jour : ${reecrites.join(", ")}`] : []),
				...(sansCommit.length ? [tr`code cité pas encore commité, le sceau ne nomme pas de commit : ${sansCommit.join(", ")}`] : []),
				...(aRelire.length ? [tr`à relire d'abord, puis à nommer : ${aRelire.join(", ")}`] : []),
				...(refusees.length ? [tr`en erreur, pas scellée(s) :`, ...lignes.map(l => "  " + l)] : []),
				...(scellees.length ? [tr`à commiter : ${e.conf.dossier}/${FICHIER_SCELLES}${reecrites.length ? tr(" et les pages réécrites") : ""}`] : []),
			]);
			return refusees.length ? CODES.erreur : CODES.ok;
		},
	},
];
