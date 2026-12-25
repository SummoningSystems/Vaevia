// Interface et réponses en deux langues (25/12/2026) : dictionnaires complets (interface, serveur, CLI), langue d'une
// requête (cookie, Accept-Language, WDD_LANGUE), pages et bandeau, lien EN / FR, notifications dans la langue du serveur.
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { appel, dossierTemp, nettoyer, serveurTest, projet, session } from "./aide.ts";
import { RACINE_OUTIL } from "../src/config.ts";
import { langueDe, reglerLangue, enLangue } from "../src/langue.ts";
import { composer } from "../src/notifications.ts";
import type { Serveur } from "../src/principal.ts";
import EN_SERVEUR from "../src/en.ts";
import EN_CLI from "../../cli/en.ts";
import EN_SITE from "../../site/en.js";
import { textesTr } from "./textes.ts";

const lire = (d: string, re: RegExp) => fs.readdirSync(path.join(RACINE_OUTIL, d)).filter(f => re.test(f)).map(f => [d + "/" + f, fs.readFileSync(path.join(RACINE_OUTIL, d, f), "utf8")]);

describe("langue : dictionnaires", () => {
	const verifier = (sources: string[][], en: Record<string, string>) => {
		const manquants: string[] = [];
		for (const [f, src] of sources) for (const cle of textesTr(src)) if (!Object.hasOwn(en, cle)) manquants.push(`${f} : ${cle}`);
		assert.deepEqual([...new Set(manquants)], []);
		for (const [fr, an] of Object.entries(en)) {
			const n = new Set(fr.match(/\{\d+\}/g) || []);
			for (const x of an.match(/\{\d+\}/g) || []) assert.ok(n.has(x), `« ${fr} » : ${x} n'existe pas en français`);
		}
	};
	test("interface : chaque texte a son anglais, et ne garde que ses valeurs", async () => {
		const en = (await import("../ui/js/en.js" as string)).default;
		verifier([...lire("serveur/ui/js", /^(?!en|langue).*\.js$/), ...lire("serveur/ui", /^ui\.js$/)], en);
	});
	test("serveur", () => verifier(lire("serveur/src", /^(?!en|langue).*\.ts$/), EN_SERVEUR));
	test("construction du Wiki (build.js, règles des notes, schémas)", () => verifier(lire("site", /^(?!en|langue|banc).*\.js$/), EN_SITE));
	test("CLI", () => verifier(lire("cli", /^(?!en|langue).*\.ts$/), EN_CLI));
	test("Wiki : les textes anglais du gabarit, du module et de l'adaptateur ont les clés du français", () => {
		const objet = (f: string, nom: string) => {
			const src = fs.readFileSync(path.join(RACINE_OUTIL, "site", f), "utf8"), m = new RegExp(`const ${nom} = (?:Object\\.freeze\\()?(\\{[\\s\\S]*?\\n\\t*\\})\\)?;`).exec(src);
			assert.ok(m, `${f} : ${nom}`); return (0, eval)("(" + m[1] + ")") as Record<string, unknown>;
		};
		const cles = (o: unknown, p = ""): string[] => o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => [p + k, ...cles(v, p + k + ".")]) : [];
		// diff.champs et diff.mots : mots des données du build à traduire, donc vides en français.
		const ui = (n: string) => cles(objet("gabarit/template.html", n)).filter(k => !/^diff\.(champs|mots)\./.test(k)).sort();
		assert.deepEqual(ui("UI_EN"), ui("UI_FR"));
		const fr = objet("retours/retours.js", "TEXTES"), en = objet("retours/retours.js", "TEXTES_EN");
		assert.deepEqual(cles(en).sort(), cles(fr).filter(k => !/^prefillCats/.test(k)).sort());
		// « status » : les mêmes mots que l'interface, déjà ceux du module en anglais.
		assert.deepEqual(cles(objet("retours/stockage-http.js", "textesEn")).sort(), cles(objet("retours/stockage-http.js", "textes")).filter(k => !/^status/.test(k)).sort());
	});
});

describe("langue : requêtes", () => {
	let s: Serveur, tmp: string, u: string, c: string;
	before(async () => { tmp = dossierTemp("langue"); s = await serveurTest(path.join(tmp, "donnees")); u = s.url; await projet(u, "jardin"); c = await session(u, "jardin", "lea", "lecteur", "Léa"); });
	after(async () => { await s.arreter(); nettoyer(tmp); reglerLangue("fr"); });
	const de = (h: Record<string, string>) => langueDe({ headers: h } as never);

	test("cookie, puis Accept-Language (poids compris), puis la langue du serveur", () => {
		assert.equal(de({}), "fr"); assert.equal(de({ "accept-language": "*" }), "fr", "ce qu'envoie Node");
		assert.equal(de({ "accept-language": "en-US,en;q=0.9,fr;q=0.8" }), "en"); assert.equal(de({ "accept-language": "en;q=0.3,fr-CA;q=0.8" }), "fr");
		assert.equal(de({ "accept-language": "de-DE,de;q=0.9" }), "en", "autre langue : l'anglais"); assert.equal(de({ "accept-language": "de,fr;q=0.5" }), "fr");
		assert.equal(de({ cookie: "a=1; vaevia_langue=fr", "accept-language": "en" }), "fr"); assert.equal(de({ cookie: "vaevia_langue=xx", "accept-language": "en" }), "en");
		reglerLangue("en"); assert.equal(de({ "accept-language": "*" }), "en"); reglerLangue("fr");
	});
	test("erreurs, pages et bandeau", async () => {
		assert.equal((await appel(u, "/api/p/jardin/retours")).corps.message, "session requise (lien d'invitation ou de reconnexion)");
		const r = await appel(u, "/api/p/jardin/retours/abc", { cookie: c, entetes: { "Accept-Language": "en" } });
		assert.equal(r.corps.message, "unknown route");
		const p = await appel(u, "/p/jardin/", { cookie: c, entetes: { "Accept-Language": "en" } });
		assert.match(p.texte, /<html lang="en">/); assert.match(p.texte, /<h1>Wiki not published yet<\/h1>/); assert.match(p.texte, />Home<\/span>/); assert.match(p.texte, /href="\?langue=fr"/);
		const f = await appel(u, "/p/jardin/", { cookie: c });
		assert.match(f.texte, /<html lang="fr">/); assert.match(f.texte, /Wiki pas encore publié/); assert.match(f.texte, /href="\?langue=en"/);
	});
	test("deux requêtes en même temps gardent chacune leur langue", async () => {
		const l = await Promise.all(Array.from({ length: 12 }, (_, i) => appel(u, "/api/p/jardin/retours", { methode: "POST", cookie: c, corps: {}, entetes: { "Accept-Language": i % 2 ? "en" : "fr" } })));
		l.forEach((r, i) => assert.match(r.corps.message, i % 2 ? /^the reader role does not write/ : /^le rôle lecteur n'écrit pas/));
	});
	test("lien EN / FR : cookie d'un an, même adresse sans le paramètre ; valeur inconnue ignorée", async () => {
		const r = await fetch(u + "/p/jardin/b/?langue=en&x=1", { redirect: "manual" });
		assert.equal(r.status, 303); assert.equal(r.headers.get("location"), "/p/jardin/b/?x=1"); assert.match(String(r.headers.get("set-cookie")), /^vaevia_langue=en; Path=\/; Max-Age=31536000; SameSite=Lax/);
		const x = await fetch(u + "/p/jardin/?langue=zz", { redirect: "manual" });
		assert.equal(x.headers.get("location"), "/p/jardin/"); assert.equal(x.headers.get("set-cookie"), null);
	});
	test("build et notes : résumé, avertissements et erreurs dans la langue de la requête ; historique d'un ticket", async () => {
		const m = await session(u, "jardin", "max", "mainteneur", "Max"), en = { "Accept-Language": "en" };
		const data = (x: object) => ({ title: "J", generated: "2026-12-25T00:00:00Z", kinds: { p: "P" }, tabs: [{ id: "a", label: "A", sections: [{ id: "s", title: "S", items: [{ id: "i", kind: "p", name: "I", ...x }] }] }] });
		const b = await appel(u, "/api/p/jardin/builds", { methode: "POST", cookie: m, corps: { ...data({}), kinds: {} }, entetes: en });
		assert.match(b.corps.resume, /^OK \d+ KB · 1 tabs · 1 items \(p 1\)/, b.texte); assert.match(b.corps.avertissements[0], /^kind “p” without a label/);
		const f = await appel(u, "/api/p/jardin/builds", { methode: "POST", cookie: m, corps: data({}) });
		assert.match(f.corps.resume, /^OK \d+ Ko · 1 onglets · 1 éléments/);
		const e = await appel(u, "/api/p/jardin/builds", { methode: "POST", cookie: m, corps: data({ kind: "" }), entetes: en });
		assert.equal(e.status, 422); assert.match(e.corps.message, /^error: tab “a”.*kind missing/s);
		const n = (l: object) => appel(u, "/api/p/jardin/notes/notes_2026-12-25.json", { methode: "PUT", cookie: m, corps: { title: "T", date: "2026-12-25", changes: [{ id: "a" }] }, entetes: l as Record<string, string> });
		assert.match((await n(en)).texte, /what's new a without “subject”/); assert.match((await n({})).texte, /nouveauté a sans « subject »/);
		const t = (await appel(u, "/api/p/jardin/tickets", { cookie: m, corps: { titre: "Pris (vite)" } })).corps;
		assert.equal((await appel(u, `/api/p/jardin/tickets/${t.id}/prendre`, { cookie: m, corps: { version: t.version } })).status, 200);
		const h = async (l: object) => (await appel(u, `/api/p/jardin/tickets/${t.id}/historique`, { cookie: m, entetes: l as Record<string, string> })).corps.historique.map((x: { sujet: string }) => x.sujet);
		assert.deepEqual(await h(en), [`ticket ${t.id}: taken (Pris (vite))`, `ticket ${t.id}: creation (Pris (vite))`]); assert.deepEqual(await h({}), [`ticket ${t.id} : pris (Pris (vite))`, `ticket ${t.id} : création (Pris (vite))`]);
	});
	test("notification : pluriels des deux langues", () => {
		const e = [{ type: "retour", nom: "Tomate", texte: "trop fort", quand: "" }] as never;
		assert.equal(composer("Jardin", "http://x", e, "complet"), "Jardin : 1 nouveau retour.\nhttp://x\n• Retour sur Tomate : trop fort");
		assert.equal(enLangue("en", () => composer("Jardin", "http://x", e, "complet")), "Jardin: 1 new feedback item.\nhttp://x\n• Feedback on Tomate: trop fort");
	});
});
