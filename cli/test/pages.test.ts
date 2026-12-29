// Pages rédigées du Wiki (29/12/2026) : site/pages.js (lecture, contrôles), site/pages-rendu.js (mise en page, schémas),
// build.js (onglet « pages », « À valider », santé), cli/pages.ts (« vaevia pages check | sources | seal »), « vaevia publish ».
// Une page est écrite par un agent à partir du code d'un projet : son texte est traité comme une donnée (échappé partout).
import "./francais.ts";
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { appel, docRetour, dossierTemp, nettoyer, serveurTest, projet, session } from "../../serveur/test/aide.ts";
import type { Serveur } from "../../serveur/src/principal.ts";
import { RACINE, environnement, lancer } from "./aide-cli.ts";

const exiger = createRequire(import.meta.url);
const { lirePage, lireSource, examiner, texteBlocs } = exiger(path.join(RACINE, "site", "pages.js"));
const { rendrePage, schemaMermaid } = exiger(path.join(RACINE, "site", "pages-rendu.js"));
const { dessinerSchema } = exiger(path.join(RACINE, "site", "schema-svg.js"));
const rendre = (texte: string, o: any = {}) => rendrePage(lirePage("p", texte), { ancre: "guide--p", lienPage: () => null, lienFiche: () => null, images: {}, etats: new Map(), aValider: true, ...o });
const LONG = "Un texte assez long pour ne pas passer pour une ébauche. ".repeat(8);
const DATA = { title: "Essai", generated: "2026-12-29T10:00:00Z", tabs: [{ id: "fiches", label: "Fiches", sections: [{ id: "s", title: "S", items: [{ id: "un", kind: "chose", name: "Un" }] }] }] };

describe("pages rédigées : lecture (site/pages.js)", () => {
	test("en-tête français ou anglais, titre repris de la première ligne #, clé inconnue signalée", () => {
		const a = lirePage("a", "---\ntitre: Les sessions\nresume: Court\ngroupe: Serveur\nordre: 20\nalias: [session, \"cookie\"]\nretours: [Ab12]\n---\n\nTexte.");
		assert.deepEqual([a.titre, a.resume, a.groupe, a.ordre, a.alias, a.retours, a.erreurs], ["Les sessions", "Court", "Serveur", 20, ["session", "cookie"], ["Ab12"], []]);
		const b = lirePage("b", "---\ntitle: Sessions\nsummary: Short\ngroup: Server\norder: 3\naliases: [s]\nfeedback: [x]\n---\n# Autre\nText.");
		assert.deepEqual([b.titre, b.resume, b.groupe, b.ordre, b.alias, b.retours], ["Sessions", "Short", "Server", 3, ["s"], ["x"]]);
		assert.equal(b.blocs.length, 1, "le titre # n'est pas répété");
		assert.equal(lirePage("c", "# Titre `code`\n\nTexte.").titre, "Titre code");
		assert.match(lirePage("d", "---\nauteur: moi\n---\nTexte.").erreurs.map((e: any) => e.message).join("\n"), /clé inconnue « auteur »[\s\S]*titre manquant/);
		assert.match(lirePage("Page_1", "# T").erreurs[0].message, /nom de fichier « Page_1\.md »/);
	});
	test("sources : chemin, lignes, adresse https ; une sortie du dépôt ou une forme fausse est refusée", () => {
		assert.deepEqual(lireSource("src/a.ts:10-42"), { ref: "src/a.ts:10-42", chemin: "src/a.ts", debut: 10, fin: 42 });
		assert.deepEqual(lireSource("./src/a.ts:7"), { ref: "src/a.ts:7", chemin: "src/a.ts", debut: 7, fin: 7 });
		assert.deepEqual(lireSource("docs/b.md"), { ref: "docs/b.md", chemin: "docs/b.md" });
		assert.deepEqual(lireSource("https://exemple.org/doc"), { ref: "https://exemple.org/doc", url: "https://exemple.org/doc" });
		assert.equal(lireSource("app/[slug]/page.tsx:3").chemin, "app/[slug]/page.tsx");
		for (const f of ["../secret.ts:1", "src/../../x", "/etc/passwd", "C:\\a.ts:1", "a.ts:9-3", "a.ts:0", "", "http://exemple.org", "javascript:alert(1)"]) assert.equal(lireSource(f), null, f);
		const p = lirePage("p", "# T\n\nUn.^[a.ts:1-2; b.ts] Deux.^[a.ts:1-2]\n\nFaux.^[a.ts:9-3]");
		assert.deepEqual(p.sources.map((s: any) => s.ref), ["a.ts:1-2", "b.ts"]);
		assert.match(p.erreurs[0].message, /citation illisible « a\.ts:9-3 »/); assert.equal(p.erreurs[0].ligne, 5);
	});
	test("encadrés : un nom, unique, du texte ; les sources de l'encadré le suivent", () => {
		const p = lirePage("p", "# T\n\n> [!CONTRADICTION] duree\n> Le code dit 30 jours.^[a.ts:1]\n> Le README dit 7.^[README.md:4]\n\n> [!QUESTION] pourquoi\n> Rien ne le dit.\n\n> [!NOTE]\n> Une note.");
		assert.deepEqual(p.encadres.map((e: any) => [e.id, e.sorte, e.texte, e.sources]), [["duree", "contradiction", "Le code dit 30 jours. Le README dit 7.", ["a.ts:1", "README.md:4"]], ["pourquoi", "question", "Rien ne le dit.", []]]);
		const f = lirePage("p", "# T\n\n> [!CONTRADICTION]\n> Sans nom.\n\n> [!QUESTION] a\n> Un.\n\n> [!QUESTION] a\n> Deux.\n\n> [!DANGER] b\n> Trois.").erreurs.map((e: any) => e.message).join("\n");
		assert.match(f, /un nom court est attendu/); assert.match(f, /encadré « a » en double/); assert.match(f, /encadré « DANGER » inconnu/);
	});
	test("santé : lien cassé et section inconnue en erreur ; orpheline, sans source, sujet et mention signalés", () => {
		const x = examiner([
			lirePage("accueil", `# Accueil\n\n${LONG}^[a.ts:1] Voir [la suite](suite.md), [[Pas encore]] et [[pas encore]].`),
			lirePage("suite", `# La suite\n\n## Ici\n\n${LONG}^[a.ts:1] [Accueil](accueil.md#nulle-part), [x](perdue.md). Les horloges sont ailleurs.`),
			lirePage("horloge", `---\ntitre: Horloge\nalias: [horloges]\n---\n${LONG}`),
		]);
		const e = x.erreurs.map((c: any) => `${c.page} ${c.code} ${c.message}`).join("\n");
		assert.equal(x.erreurs.length, 2); assert.match(e, /suite lien lien vers « accueil\.md#nulle-part » : section inconnue/); assert.match(e, /suite lien lien vers « perdue\.md », page inconnue/);
		assert.deepEqual(x.sujets, [{ nom: "Pas encore", pages: ["accueil"] }]);
		assert.deepEqual(x.mentions, [{ page: "suite", vers: "horloge" }]);
		const codes = x.avertissements.filter((c: any) => c.page === "horloge").map((c: any) => c.code);
		assert.deepEqual(codes.sort(), ["orpheline", "sans-lien", "sans-source"]);
	});
	test("une partie longue sans source, une contradiction à une seule source : signalées", () => {
		const x = examiner([lirePage("a", `# A\n\n${LONG}^[a.ts]\n\n## Libre\n\n${LONG}\n\n> [!CONTRADICTION] c\n> Un seul côté.^[a.ts:1]`)]);
		assert.deepEqual(x.avertissements.map((c: any) => c.code).sort(), ["contradiction"], "la partie cite une source dans son encadré");
		const y = examiner([lirePage("o", `# O\n\n${LONG}^[a.ts] [a](a.md)`), lirePage("a", `# A\n\n${LONG}^[a.ts] [o](o.md)\n\n## Libre\n\n${LONG}`)]);
		assert.match(y.avertissements[0].message, /« Libre » : aucune source dans cette partie/);
	});
});

describe("pages rédigées : mise en page (site/pages-rendu.js)", () => {
	test("aucun HTML du texte n'est repris : balises, attributs, adresses actives", () => {
		const r = rendre("# T\n\n<img src=x onerror=alert(1)> **<b>gras</b>** `<script>` [clic](javascript:alert(1)) [q](https://a.fr/\"onmouseover=\"x)\n\n| <i>a</i> | b |\n|---|---|\n| <svg/onload=x> | c |\n\n```html\n<script>alert(1)</script>\n```\n\n> [!NOTE]\n> <iframe src=x>\n\n## \"><script>x</script>\n\n![<b>](data:text/html;base64,PHNjcmlwdD4=)");
		assert.ok(!/<(script|img|iframe|svg|b|i)\b/i.test(r.html), r.html);
		// Aucune balise ne porte un attribut d'événement ni une adresse active.
		for (const b of r.html.match(/<[a-z][^>]*>/gi) || []) assert.ok(!/\son\w+\s*=|javascript:|data:text/i.test(b.replace(/"[^"]*"/g, m => /^"(javascript:|data:text)/i.test(m) ? m : '""')), b);
		assert.ok(r.html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
	});
	test("sources numérotées, état changé marqué ; lien web en https, lien vers une fiche seulement si elle existe", () => {
		const r = rendre("# T\n\nUn.^[a.ts:1; b.ts:2] Encore.^[a.ts:1]\n\n[site](https://exemple.org/a?b=1&c=2) [oui](#fiches--un) [non](#fiches--deux)", { etats: new Map([["b.ts:2", "changee"]]), lienFiche: (c: string) => c === "fiches--un" ? c : null });
		assert.deepEqual([...r.html.matchAll(/href="#guide--p--source-(\d)"/g)].map(m => m[1]), ["1", "2", "1"]);
		assert.equal((r.html.match(/pg-src[^"]*perimee/g) || []).length, 1);
		assert.match(r.html, /<a href="https:\/\/exemple\.org\/a\?b=1&amp;c=2"[^>]*rel="noopener/);
		assert.match(r.html, /href="#fiches--un"/); assert.ok(!r.html.includes("fiches--deux") && r.html.includes("non"));
	});
	test("schémas : flowchart et sequenceDiagram en image, sans rien d'actif ; une ligne non comprise laisse le texte et avertit", () => {
		const svg = (s: string) => { const r = schemaMermaid(s); assert.ok(r.image, r.erreur); return Buffer.from(r.image.split(",")[1], "base64").toString("utf8"); };
		const f = svg("flowchart LR\n  A[\"<script>x</script>\"] -->|oui & non| B{Choix}\n  B -.-> C((Fin))\n  subgraph S [Serveur]\n    C\n  end");
		assert.ok(!f.includes("<script") && f.includes("oui &amp; non") && f.includes(">Serveur<") === false || f.includes("Choix"));
		const q = svg("sequenceDiagram\n  participant A as Page\n  A->>B: demande\n  B-->>A: réponse\n  loop toutes les 2 s\n    A->>A: attend\n  end");
		assert.ok(q.includes(">Page<") && q.includes(">demande<") && q.includes("toutes les 2 s"));
		const g = schemaMermaid("gantt\n  title X"); assert.ok(!g.image && g.erreur);
		const r = rendre("# T\n\n```mermaid\npie\n  \"a\" : 3\n```"); assert.match(r.html, /<pre/); assert.equal(r.avertissements.length, 1);
	});
	test("enchaînement : part de la première étape écrite, contourne les boîtes, un retour n'est pas une dépendance circulaire", () => {
		const n = (id: string) => ({ id, label: id }), s = { noeuds: ["debut", "milieu", "fin"].map(n), liens: [{ de: "debut", vers: "milieu", texte: "avance" }, { de: "milieu", vers: "fin" }, { de: "debut", vers: "fin", texte: "saute" }, { de: "fin", vers: "debut", texte: "revient" }] };
		const o = dessinerSchema(s, { flux: true }), y = (t: string) => Number(new RegExp(`y="([\\d.]+)" text-anchor="middle" font-weight="600">${t}<`).exec(o)![1]);
		assert.ok(y("debut") < y("milieu") && y("milieu") < y("fin"));
		assert.ok(!o.includes("circulaire") && !o.includes('class="c"'));
		assert.equal((o.match(/d="M[^"]*C[^"]*V[^"]*C/g) || []).length, 2, "les deux liens qui sautent une couche passent à côté de la boîte");
		assert.ok(!/NaN|undefined/.test(o));
		// Un schéma de fiche (imports) garde son tracé : pas de passages.
		assert.ok(!/d="M[^"]*V/.test(dessinerSchema(s)));
	});
});

describe("pages rédigées : build.js", () => {
	const tmp = dossierTemp("pages-build"); after(() => nettoyer(tmp));
	const construire = (pages: Record<string, any>[], args: string[] = ["--no-notes"], avant: any = DATA) => {
		const f = path.join(tmp, "d" + Math.random().toString(36).slice(2, 8) + ".json"), page = f.replace(/json$/, "html"), d = structuredClone(avant);
		if (pages.length) d.tabs.unshift({ id: "guide", label: "Comprendre", pages: true, sections: [{ id: "g", title: "Départ", items: pages.map(p => ({ kind: "guide", name: p.id, origine: "agent", ...p })) }] });
		fs.writeFileSync(f, JSON.stringify(d));
		const r = spawnSync(process.execPath, [path.join(RACINE, "site", "build.js"), f, page, ...args], { encoding: "utf8", env: { ...process.env, VAEVIA_LANG: "fr" } });
		const html = fs.existsSync(page) ? fs.readFileSync(page, "utf8") : "", m = /<script type="application\/json" id="data">([\s\S]*?)<\/script>/.exec(html) || /id="codex-data"[^>]*>([\s\S]*?)<\/script>/.exec(html);
		return { ...r, html, d: m ? JSON.parse(m[1]) : null, sortie: r.stdout + r.stderr };
	};
	const notes = path.join(tmp, "notes"); fs.mkdirSync(notes);
	const P = (id: string, page: string, x: any = {}) => ({ id, page, sources: lirePage(id, page).sources.map((s: any) => ({ ref: s.ref })), ...x });

	test("page mise en page, résumé, contradiction dans « À valider » ; --no-notes (testeur) : pas de point", () => {
		const page = `# A\n\n${LONG}^[a.ts:1] [fiche](#fiches--un)\n\n> [!CONTRADICTION] duree\n> Le code dit 30.^[a.ts:1] La doc 7.^[b.md:1]`;
		const r = construire([P("a", page)], ["--notes-dir", notes]);
		assert.equal(r.status, 0, r.sortie); assert.match(r.sortie, /pages : 1/);
		assert.ok(r.html.includes("guide:a:duree"), "ref stable de la réponse"); assert.ok(r.html.includes("Relevé dans les pages"));
		const t = construire([P("a", page)]);
		assert.equal(t.status, 0, t.sortie); assert.ok(!t.html.includes("guide:a:duree") && !t.html.includes("Relevé dans les pages"));
		assert.match(t.html, /Deux sources se contredisent/, "l'encadré reste dans la page");
	});
	test("source changée : la page porte l'alerte, le build réussit et avertit", () => {
		const r = construire([P("a", `# A\n\n${LONG}^[a.ts:1]`, { sources: [{ ref: "a.ts:1", etat: "changee" }], verifie: { date: "2026-12-01", commit: "abc123" } })]);
		assert.equal(r.status, 0, r.sortie); assert.match(r.sortie, /pages à relire[^\n]* : a /);
	});
	test("lien cassé, page illisible, onglet « pages » mal formé : le build échoue ; ancre de fiche inconnue : avertissement", () => {
		const f = construire([P("a", "# A\n\n[x](perdue.md)")]); assert.notEqual(f.status, 0); assert.match(f.sortie, /page « a », ligne 3 : lien vers « perdue\.md »/);
		assert.notEqual(construire([{ id: "a", name: "A" }]).status, 0);
		const w = construire([P("a", `# A\n\n${LONG} [x](#fiches--rien)`)]); assert.equal(w.status, 0, w.sortie); assert.match(w.sortie, /1 lien\(s\) vers une ancre inconnue/);
	});
	test("le HTML d'une page ne se prend jamais dans data.json", () => {
		const r = construire([P("a", `# A\n\n${LONG}`, { rendu: { html: "<script>vole()</script>", plan: [], sources: [] } })]);
		assert.ok(!r.html.includes("vole()"), r.sortie);
	});
	test("sans pages : rien ne change, ni « pages : » dans le résumé", () => {
		const r = construire([]); assert.equal(r.status, 0, r.sortie); assert.doesNotMatch(r.sortie, /pages :/);
	});
	test("changements entre versions : une page modifiée dit quelle partie, pas tout son texte", () => {
		const v1 = `# A\n\n${LONG}\n\n## Durée\n\nTrente jours.\n\n## Stable\n\nPareil.`, avant = path.join(tmp, "avant.json");
		const d = structuredClone(DATA) as any; d.tabs.unshift({ id: "guide", label: "Comprendre", pages: true, sections: [{ id: "g", title: "Départ", items: [{ kind: "guide", name: "a", ...P("a", v1) }] }] });
		fs.writeFileSync(avant, JSON.stringify(d));
		const r = construire([P("a", v1.replace("Trente", "Sept"))], ["--no-notes", "--precedent", avant]);
		assert.equal(r.status, 0, r.sortie); assert.match(r.sortie, /changements : 1 modifiés, 0 ajoutés, 0 retirés/);
	});
});

describe("pages rédigées : vaevia pages, vaevia publish", () => {
	let s: Serveur, tmp: string, env: Record<string, string>, code: string, agent: string, adm: string;
	const git = (...a: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@localhost", "-c", "core.autocrlf=false", "-c", "commit.gpgsign=false", ...a], { cwd: code, encoding: "utf8" });
	const ecrire = (f: string, t: string) => { fs.mkdirSync(path.dirname(path.join(code, f)), { recursive: true }); fs.writeFileSync(path.join(code, f), t); };
	const lire = (f: string) => fs.readFileSync(path.join(code, f), "utf8");
	const outil = (args: string[]) => lancer(env, args, { cwd: code, env: { OUTIL_JETON: agent } });
	const config = (publier: any) => ecrire(".outil.json", JSON.stringify({ serveur: s.url, projet: "jardin", publier: { exporteur: ["node", "export.mjs", "{data}"], ...publier } }));
	const SESSIONS = "export const JOURS = 30;\nexport function ouvrir(compte) {\n\treturn { compte, fin: Date.now() + JOURS * 86400000 };\n}\n\nexport function fermer(id) {\n\treturn supprimer(id, \"déconnexion\");\n}\n";
	before(async () => {
		tmp = dossierTemp("cli-pages"); env = environnement(tmp);
		s = await serveurTest(path.join(tmp, "donnees")); await projet(s.url, "jardin"); adm = await session(s.url, "jardin", "adm", "admin");
		agent = (await appel(s.url, "/api/admin/jetons", { cookie: adm, corps: { projet: "jardin", nom: "Agent pages" } })).corps.jeton;
		code = path.join(tmp, "code"); fs.mkdirSync(code); git("init", "-q");
		ecrire("src/sessions.js", SESSIONS); ecrire("export.mjs", `import fs from "node:fs"; fs.writeFileSync(process.argv[2], ${JSON.stringify(JSON.stringify(DATA))});`);
		ecrire("docs/wiki/README.md", "# Pour qui ouvre ce dossier\n\n[cassé](rien.md)");
		ecrire("docs/wiki/accueil.md", `---\ntitre: Vue d'ensemble\nordre: 1\n---\n${LONG}^[src/sessions.js] Voir [les sessions](sessions.md).`);
		ecrire("docs/wiki/sessions.md", `---\ntitre: Les sessions\ngroupe: Serveur\n---\nOuvrir une session la garde trente jours.^[src/sessions.js:1-4] Fermer la supprime.^[src/sessions.js:6-8]\n\n${LONG} Retour à [l'accueil](accueil.md).`);
		config({ pages: "docs/wiki" }); git("add", "-A"); git("commit", "-qm", "départ");
	});
	after(async () => { await s.arreter(); nettoyer(tmp); });

	test("réglages refusés : dossier hors du dépôt, clé inconnue, adresse sans {chemin} ; sans la clé : « sans_pages », rien n'est publié", async () => {
		for (const [pages, m] of [["../autre", /un dossier du dépôt/], [{ dossier: "docs/wiki", lien: 1 }, /clé inconnue « publier\.pages\.lien »/], [{ dossier: "docs/wiki", source_url: "https://exemple.org/" }, /contient \{chemin\}/], [{ dossier: "docs/wiki", source_url: "http://exemple.org/{chemin}" }, /https/]] as const) {
			config({ pages }); const r = await outil(["pages", "check"]); assert.notEqual(r.code, 0); assert.match(r.stderr, m);
		}
		config({}); const r = await outil(["pages", "check", "--json"]); assert.notEqual(r.code, 0); assert.equal(r.json.erreur.code, "sans_pages");
		const p = await outil(["publish", "--json"]); assert.equal(p.code, 0, p.stderr); assert.equal(p.json.pages, undefined); assert.doesNotMatch(p.json.resume, /pages :/);
		config({ pages: "docs/wiki" });
	});
	test("check : à sceller, README ignoré ; sources : la phrase en face du code", async () => {
		const r = await outil(["pages", "check", "--json"]);
		assert.equal(r.code, 0, r.stderr); assert.deepEqual(r.json.pages.map((p: any) => p.id), ["accueil", "sessions"]);
		assert.deepEqual([r.json.erreurs, r.json.a_relire, r.json.non_scellees], [[], [], ["accueil", "sessions"]]);
		const x = await outil(["pages", "sources", "sessions", "--json"]);
		assert.equal(x.json.passages[0].texte, "Ouvrir une session la garde trente jours."); assert.equal(x.json.passages[0].sources[0].code[0], "1\texport const JOURS = 30;");
		assert.equal(x.json.passages[1].texte, "Fermer la supprime."); assert.equal(x.json.passages[1].sources[0].code.length, 3);
		assert.match((await outil(["pages", "sources", "sessions"])).stdout, /6\texport function fermer/);
		assert.notEqual((await outil(["pages", "sources", "perdue"])).code, 0);
	});
	test("sources : une citation sous un tableau montre le tableau ; une longue page sort en parties, passages entiers", async () => {
		const long = Array.from({ length: 500 }, (_, i) => `export const v${i} = ${i}; // ${"x".repeat(60)}`).join("\n");
		ecrire("src/long.js", long);
		ecrire("docs/wiki/longue.md", "# Longue\n\n| Mot | Sens |\n|---|---|\n| Domaine | la carte |\n\n^[src/long.js:1-2]\n\n" + Array.from({ length: 9 }, (_, i) => `Phrase ${i}. ^[src/long.js:${i * 50 + 1}-${i * 50 + 50}]`).join("\n\n") + "\n");
		const j = await outil(["pages", "sources", "longue", "--json"]); assert.equal(j.json.passages.length, 10); assert.equal(j.json.passages[0].texte, "(au-dessus) Domaine : la carte");
		const p1 = (await outil(["pages", "sources", "longue", "--part", "1", "--json"])).json, n = p1.parties; assert.ok(p1.partie === 1 && n > 1);
		const l: Awaited<ReturnType<typeof outil>>[] = []; for (let i = 1; i <= n; i++) l.push(await outil(["pages", "sources", "longue", ...(i > 1 ? ["--part", String(i)] : [])]));
		assert.ok(l[0].stdout.startsWith(`partie 1 sur ${n}`)); assert.ok(/vaevia pages sources longue --part 2\s*$/.test(l[0].stdout)); assert.ok(l.every(x => x.stdout.length < 25000)); assert.ok(!l[n - 1].stdout.includes("À suivre"));
		for (let i = 0; i < 9; i++) assert.equal(l.filter(x => x.stdout.includes(`Phrase ${i}.`)).length, 1, "chaque passage une fois");
		assert.notEqual((await outil(["pages", "sources", "longue", "--part", String(n + 1)])).code, 0);
		fs.rmSync(path.join(code, "docs/wiki/longue.md")); fs.rmSync(path.join(code, "src/long.js"));
	});
	test("seal : empreinte, date, commit ; code non commité : pas de commit dans le sceau", async () => {
		const r = await outil(["pages", "seal", "--json"]), head = git("rev-parse", "--short=10", "HEAD").trim();
		assert.equal(r.code, 0, r.stderr); assert.deepEqual(r.json.scellees, ["accueil", "sessions"]);
		const l = JSON.parse(lire("docs/wiki/.sources.json")).pages.sessions; assert.equal(l.commit, head); assert.deepEqual(Object.keys(l.sources), ["src/sessions.js:1-4", "src/sessions.js:6-8"]);
		assert.ok(!lire("docs/wiki/.sources.json").includes("JOURS"), "des empreintes, jamais le code");
		assert.deepEqual((await outil(["pages", "check", "--json"])).json.non_scellees, []);
		assert.match((await outil(["pages", "seal"])).stdout, /rien à sceller/);
		// Un autre fichier cité, pas encore dans Git.
		ecrire("src/neuf.js", "export const NEUF = \"pas encore commité\";\n"); ecrire("docs/wiki/neuf.md", `# Neuf\n\n${LONG}^[src/neuf.js:1] [Accueil](accueil.md)`);
		const n = await outil(["pages", "seal", "--json"]); assert.deepEqual([n.json.scellees, n.json.sans_commit], [["neuf"], ["neuf"]]);
		assert.equal(JSON.parse(lire("docs/wiki/.sources.json")).pages.neuf.commit, undefined);
		fs.rmSync(path.join(code, "src/neuf.js")); fs.rmSync(path.join(code, "docs/wiki/neuf.md"));
		assert.equal((await outil(["pages", "seal", "accueil"])).code, 0); assert.equal(JSON.parse(lire("docs/wiki/.sources.json")).pages.neuf, undefined, "une page supprimée quitte le sceau");
	});
	test("lignes déplacées : suivies, réécrites au prochain seal ; indentation changée : toujours à jour", async () => {
		ecrire("src/sessions.js", "// Un en-tête\n// ajouté.\n" + SESSIONS.replaceAll("\t", "    "));
		const r = await outil(["pages", "check", "--json"]);
		assert.deepEqual(r.json.deplacees.map((d: any) => [d.ref, d.vers]), [["src/sessions.js:1-4", "src/sessions.js:3-6"], ["src/sessions.js:6-8", "src/sessions.js:8-10"]]);
		assert.deepEqual(r.json.a_relire.map((x: any) => x.page), ["accueil"], "la vue d'ensemble cite le fichier entier");
		const x = await outil(["pages", "seal", "--json"]); assert.deepEqual([x.json.reecrites, x.json.a_relire], [["sessions"], ["accueil"]]);
		assert.match(lire("docs/wiki/sessions.md"), /\^\[src\/sessions\.js:3-6\][^^]*\^\[src\/sessions\.js:8-10\]/);
		assert.equal((await outil(["pages", "seal", "accueil"])).code, 0);
	});
	test("code changé : à relire, jamais scellé sans être nommé ; publié avec l'alerte", async () => {
		ecrire("src/sessions.js", lire("src/sessions.js").replace("JOURS = 30", "JOURS = 7"));
		const r = await outil(["pages", "check", "--json"]);
		assert.equal(r.code, 0); assert.deepEqual(r.json.a_relire.find((x: any) => x.page === "sessions").sources, [{ ref: "src/sessions.js:3-6", etat: "changee" }]);
		assert.match((await outil(["pages", "seal"])).stdout, /à relire d'abord, puis à nommer : accueil, sessions/);
		assert.match((await outil(["pages", "sources", "sessions"])).stdout, /changée depuis le sceau/);
		const p = await outil(["publish", "--json"]);
		assert.equal(p.code, 0, p.stderr); assert.deepEqual(p.json.pages.perimees, ["accueil", "sessions"]);
		const html = (await appel(s.url, "/p/jardin/", { cookie: adm })).texte;
		assert.ok(html.includes("Les sessions") && html.includes("src/sessions.js:3-6") && html.includes("changee"));
		assert.ok(!html.includes("JOURS"), "le Wiki reçoit le chemin et les lignes, pas le code");
		assert.equal((await outil(["pages", "seal", "--all"])).code, 0);
		assert.deepEqual((await outil(["pages", "check", "--json"])).json.a_relire, []);
	});
	test("source disparue : à relire, refusée au sceau ; jamais scellée : erreur, publish refuse et n'envoie rien", async () => {
		const avant = lire("docs/wiki/sessions.md"), build = (await appel(s.url, "/api/p/jardin/builds", { bearer: agent })).corps.dernier.build;
		fs.renameSync(path.join(code, "src/sessions.js"), path.join(code, "src/ailleurs.js"));
		const r = await outil(["pages", "check", "--json"]); assert.equal(r.code, 0); assert.equal(r.json.a_relire.length, 2);
		const x = await outil(["pages", "seal", "sessions"]); assert.equal(x.code, 1); assert.match(x.stdout + x.stderr, /source disparue/);
		fs.renameSync(path.join(code, "src/ailleurs.js"), path.join(code, "src/sessions.js"));
		ecrire("docs/wiki/sessions.md", avant + "\n\nFaux.^[src/Sessions.js:1] Trop loin.^[src/sessions.js:1-900]\n");
		const e = await outil(["pages", "check"]); assert.equal(e.code, 1); assert.match(e.stdout, /src\/Sessions\.js:1 » : fichier introuvable/); assert.match(e.stdout, /le fichier n'a que \d+ lignes/);
		const p = await outil(["publish"]); assert.notEqual(p.code, 0); assert.match(p.stderr, /rien n'a été envoyé/);
		assert.equal((await appel(s.url, "/api/p/jardin/builds", { bearer: agent })).corps.dernier.build, build);
		ecrire("docs/wiki/sessions.md", avant);
	});
	test("source_url : lien vers le commit vérifié ; onglet déjà pris par l'exporteur : refus", async () => {
		git("add", "-A"); git("commit", "-qm", "suite"); await outil(["pages", "seal", "--all"]);
		config({ pages: { dossier: "docs/wiki", titre: "Guide", source_url: "https://exemple.org/blob/{commit}/{chemin}#L{debut}-L{fin}" } });
		const p = await outil(["publish", "--json"]); assert.equal(p.code, 0, p.stderr);
		const html = (await appel(s.url, "/p/jardin/", { cookie: adm })).texte, head = git("rev-parse", "--short=10", "HEAD").trim();
		assert.ok(html.includes(`https://exemple.org/blob/${head}/src/sessions.js#L3-L6`)); assert.ok(html.includes(`https://exemple.org/blob/${head}/src/sessions.js"`), "fichier entier : sans #L");
		config({ pages: { dossier: "docs/wiki", onglet: "fiches" } });
		const f = await outil(["publish"]); assert.notEqual(f.code, 0); assert.match(f.stderr, /écrit déjà un onglet « fiches »/);
		config({ pages: "docs/wiki" });
	});
	test("export envoyer : prévient que les pages disparaissent si data.json ne les a pas", async () => {
		ecrire("nu.json", JSON.stringify(DATA));
		const r = await outil(["export", "envoyer", "nu.json"]); assert.equal(r.code, 0, r.stderr); assert.match(r.stderr, /n'a pas les pages rédigées/);
		fs.rmSync(path.join(code, "nu.json"));
	});
	test("MCP : pages_verifier, pages_sources, pages_sceller", async () => {
		const m = (id: number, method: string, params: any) => JSON.stringify({ jsonrpc: "2.0", id, method, params });
		const r = await lancer(env, ["mcp"], { cwd: code, env: { OUTIL_JETON: agent }, entree: [m(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } }), m(2, "tools/list", {}), m(3, "tools/call", { name: "pages_verifier", arguments: {} }), m(4, "tools/call", { name: "pages_sources", arguments: { page: "sessions" } }), m(5, "tools/call", { name: "pages_sceller", arguments: { pages: ["sessions"] } })].join("\n") + "\n" });
		const l = new Map(r.stdout.trim().split("\n").map(x => { const o = JSON.parse(x); return [o.id, o]; }));
		const noms = l.get(2).result.tools.map((t: any) => t.name); for (const n of ["pages_verifier", "pages_sources", "pages_sceller"]) assert.ok(noms.includes(n), n);
		assert.match(JSON.stringify(l.get(3).result), /2 page|a_relire/); assert.match(JSON.stringify(l.get(4).result), /JOURS = 7/); assert.match(JSON.stringify(l.get(5).result), /sessions/);
	});
	test("un retour se pose sur une page, et sur une de ses parties", async () => {
		const camille = await session(s.url, "jardin", "camille", "contributeur");
		const r = await appel(s.url, "/api/p/jardin/retours", { cookie: camille, corps: docRetour({ kind: "guide", ref: "sessions", name: "Les sessions", tab: "guide", anchor: "guide--sessions", cat: "faux", field: "Durée", text: "C'est sept jours." }) });
		assert.ok(r.status < 300, JSON.stringify(r.corps));
		const l = await outil(["feedback", "list", "--json"]); assert.match(l.stdout, /C'est sept jours/);
	});
});

test("texteBlocs : le texte d'un tableau, d'une liste et d'un encadré se cherche, sans les citations", () => {
	assert.equal(texteBlocs(lirePage("p", "# T\n\n- un^[a.ts]\n- **deux**\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n> [!NOTE]\n> trois").blocs), "un deux a b 1 2 trois");
});
