// Schémas de fiche (07/12/2026, site/schema-svg.js) : nœuds et liens écrits par l'exporteur, dessinés par build.js en
// image SVG (URI data:) dans « image » de la fiche. Validation (bornes, liens vers des nœuds connus), échappement des
// textes, boucles en pointillé, légende ; dans build.js : l'image remplace le schéma dans la page, une erreur de
// schéma fait échouer le build, une fiche qui a déjà une image la garde.
import "./francais.ts";
import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dossierTemp, nettoyer } from "../../serveur/test/aide.ts";
import { RACINE } from "./aide-cli.ts";

const { validerSchema, dessinerSchema, imageSchema, MAX_NOEUDS } = createRequire(import.meta.url)(path.join(RACINE, "site", "schema-svg.js"));
const SCHEMA = {
	noeuds: [{ id: "ui", label: "src/ui", groupe: "src", note: "3 classes" }, { id: "donnees", label: "src/donnees", groupe: "src" }, { id: "qt", label: "Qt Widgets", groupe: "Qt" }],
	liens: [{ de: "ui", vers: "donnees", poids: 4 }, { de: "donnees", vers: "ui" }, { de: "ui", vers: "qt", sorte: "lie" }],
};

describe("schémas de fiche (schema-svg.js, build.js)", () => {
	const tmp = dossierTemp("schema");
	after(() => nettoyer(tmp));

	test("validation : objet, nœuds non vides et bornés, ids uniques, labels, liens vers des nœuds connus, poids positif", () => {
		assert.deepEqual(validerSchema(SCHEMA, "x"), []);
		assert.match(validerSchema([], "x")[0], /schema doit être un objet/);
		assert.match(validerSchema({ noeuds: [] }, "x")[0], /noeuds doit être une liste non vide/);
		const trop = { noeuds: Array.from({ length: MAX_NOEUDS + 1 }, (_, i) => ({ id: "n" + i, label: "N" })) };
		assert.match(validerSchema(trop, "x")[0], /81 nœuds, 80 au plus/);
		const e = validerSchema({ noeuds: [{ id: "a", label: "A" }, { id: "a", label: "x".repeat(61) }, { id: "", label: "B" }], liens: [{ de: "a", vers: "z" }, { de: "a", vers: "a", poids: -1 }] }, "fiche");
		assert.ok(e.some(m => /id « a » en double/.test(m)) && e.some(m => /label attendu, 60 caractères/.test(m)) && e.some(m => /id \(texte\) attendu/.test(m)), e.join("\n"));
		assert.ok(e.some(m => /vers « z » n'est pas un nœud/.test(m)) && e.some(m => /poids : nombre positif/.test(m)), e.join("\n"));
	});

	test("dessin : SVG autonome, textes échappés, boucle en pointillé, poids affiché, légende (groupes, sortes, boucle), thème sombre", () => {
		const piege = { noeuds: [{ id: "a", label: `<script>alert(1)</script>"&'` }, { id: "b", label: "B" }], liens: [{ de: "a", vers: "b" }] };
		const p = dessinerSchema(piege);
		assert.ok(!p.includes("<script>") && p.includes("&lt;script&gt;") && p.includes("&quot;&amp;&#39;"), "échappé");
		const s = dessinerSchema(SCHEMA);
		assert.match(s, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+" viewBox="0 0 \d+ \d+"/);
		assert.equal((s.match(/class="c"/g) || []).length, 2, "un lien de boucle et sa légende");
		assert.match(s, />dépendance circulaire</);
		assert.match(s, />4</, "poids affiché au-delà de 1");
		assert.match(s, />Qt</); assert.match(s, />lie</); assert.match(s, />3 classes</);
		assert.match(s, /@media \(prefers-color-scheme: dark\)/);
		assert.ok(!/<script|on\w+=|href=/i.test(s), "rien d'actif");
		assert.match(imageSchema(SCHEMA), /^data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+$/);
		// Un seul groupe : pas de légende de groupe.
		assert.ok(!/class="g0" x="\d+" y="[\d.]+" width="14"/.test(dessinerSchema({ noeuds: [{ id: "a", label: "A", groupe: "seul" }, { id: "b", label: "B", groupe: "seul" }], liens: [{ de: "a", vers: "b" }] })));
	});

	test("build.js : le schéma devient l'image de la fiche ; schéma faux : échec ; image déjà là : gardée, avertissement", () => {
		const data = (items: any[]) => ({ title: "Essai", generated: "2026-12-07T10:00:00Z", tabs: [{ id: "architecture", label: "Architecture", galerie: true, sections: [{ id: "s", title: "S", items }] }] });
		const construire = (d: any) => {
			const f = path.join(tmp, "data-" + Math.random().toString(36).slice(2, 8) + ".json"), page = f.replace(/\.json$/, ".html");
			fs.writeFileSync(f, JSON.stringify(d));
			const r = spawnSync(process.execPath, [path.join(RACINE, "site", "build.js"), f, page, "--no-notes"], { encoding: "utf8" });
			return { ...r, page: fs.existsSync(page) ? fs.readFileSync(page, "utf8") : "" };
		};
		const ok = construire(data([{ id: "modules", kind: "schema", name: "Modules", schema: SCHEMA }]));
		assert.equal(ok.status, 0, ok.stderr);
		assert.match(ok.page, /"image":"data:image\/svg\+xml;base64,/);
		assert.ok(!ok.page.includes('"schema":{'), "le schéma n'est pas recopié dans la page");
		const faux = construire(data([{ id: "modules", kind: "schema", name: "Modules", schema: { noeuds: [{ id: "a", label: "A" }], liens: [{ de: "a", vers: "z" }] } }]));
		assert.equal(faux.status, 1); assert.match(faux.stderr, /vers « z » n'est pas un nœud du schéma/);
		const deux = construire(data([{ id: "modules", kind: "schema", name: "Modules", image: "data:image/png;base64,iVBORw0KGgo=", schema: SCHEMA }]));
		assert.equal(deux.status, 0, deux.stderr);
		assert.match(deux.stdout + deux.stderr, /image et schema : l'image est gardée/);
		assert.match(deux.page, /"image":"data:image\/png;base64,iVBORw0KGgo="/);
	});
});
