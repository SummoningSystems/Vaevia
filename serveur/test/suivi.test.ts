// Suivi par fiche (25/12/2026, src/suivi.ts) : états déclarés par le Wiki publié, posés par l'équipe, gardés dans
// suivi.json du dépôt de design ; relus après redémarrage, livrés par le flux, jamais à un testeur ni par un agent.
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import { appel, depotDe, dossierTemp, git, nettoyer, nbCommits, projet, serveurTest, session, pause } from "./aide.ts";
import { RACINE_OUTIL } from "../src/config.ts";
import type { Serveur } from "../src/principal.ts";

const SUIVI = { titre: "Reprise", etats: [["a-reprendre", "À reprendre", "warn"], ["repris", "Repris", "good"]] };
const donneesWiki = (f: (d: any) => void = () => { }) => {
	const d = JSON.parse(fs.readFileSync(path.join(RACINE_OUTIL, "site", "examples", "data.json"), "utf8"));
	d.suivi = SUIVI; d.tabs.find((t: any) => t.id === "regles").suivi = false; f(d);
	return JSON.stringify(d);
};
const S = "/api/p/jardin/suivi";

describe("suivi par fiche", () => {
	let s: Serveur, u: string, donnees: string, maud: string, camille: string, leo: string, tess: string, agent: string;
	const publier = (brut: string) => appel(u, "/api/p/jardin/builds", { cookie: maud, brut, entetes: { "Content-Type": "application/json" } });
	const poser = (cookie: string, ref: string, etat: string, avant = "", kind = "plante") => appel(u, S, { methode: "PUT", cookie, corps: { kind, ref, etat, avant } });
	before(async () => {
		donnees = dossierTemp("suivi"); s = await serveurTest(donnees); u = s.url;
		await projet(u, "jardin");
		maud = await session(u, "jardin", "maud", "mainteneur", "Maud"); camille = await session(u, "jardin", "camille", "contributeur", "Camille");
		leo = await session(u, "jardin", "leo", "lecteur", "Léo");
		const j = await appel(u, "/api/p/jardin/jetons", { cookie: maud, corps: { nom: "Agent", role: "agent" } });
		agent = j.corps.jeton; assert.ok(agent, j.texte);
	});
	after(async () => { await s.arreter(); nettoyer(donnees); });

	test("sans Wiki publié, ou sans suivi déclaré : 400, rien d'écrit", async () => {
		assert.equal((await poser(camille, "tomate", "repris")).status, 400);
		assert.equal((await publier(donneesWiki(d => { delete d.suivi; }))).status, 201);
		assert.equal((await poser(camille, "tomate", "repris")).status, 400);
		assert.deepEqual((await appel(u, S + "?fiches=1", { bearer: agent })).corps, { titre: "", etats: [], fiches: [] });
		assert.equal((await publier(donneesWiki())).status, 201);
		const inv = await appel(u, "/api/p/jardin/invitations", { cookie: maud, corps: { role: "testeur", onglets: ["plantes"], jours: 7 } });
		tess = ((await appel(u, inv.corps.lien, { corps: { nom: "Tess" } })).entetes.get("set-cookie") || "").split(";")[0];
		assert.ok(tess, inv.texte);
	});

	test("poser, relire, changer, retirer : un commit chacun, au nom de la personne ; 409 si changé entre-temps", async () => {
		const depot = depotDe(donnees, "jardin"), n = nbCommits(depot);
		assert.equal((await poser(camille, "tomate", "a-reprendre")).status, 200);
		assert.equal(nbCommits(depot), n + 1);
		assert.match(git(depot, "log", "-1", "--format=%an|%s"), /^Camille\|suivi : .+ \(plante:tomate\) : À reprendre/);
		const e = (await appel(u, S, { cookie: leo })).corps.entrees["plante:tomate"];
		assert.equal(e.etat, "a-reprendre"); assert.equal(e.nom, "Camille");
		assert.equal((await poser(maud, "tomate", "repris", "")).status, 409, "Maud n'a pas vu l'état posé par Camille");
		assert.equal((await poser(maud, "tomate", "a-reprendre", "")).corps.inchange, true, "même état : rien à écrire");
		assert.equal((await poser(maud, "tomate", "repris", "a-reprendre")).status, 200);
		assert.equal((await poser(maud, "tomate", "", "repris")).status, 200);
		assert.deepEqual((await appel(u, S, { cookie: leo })).corps.entrees, {});
		assert.equal(nbCommits(depot), n + 3);
	});

	test("refus : état inconnu, fiche inconnue, onglet sans suivi, forme ; lecteur, testeur et agent n'écrivent pas", async () => {
		assert.equal((await poser(camille, "tomate", "inconnu")).status, 400);
		assert.equal((await poser(camille, "absente", "repris")).status, 404);
		const regle = JSON.parse(donneesWiki()).tabs.find((t: any) => t.id === "regles").sections[0].items[0];
		assert.equal((await poser(camille, regle.id, "repris", "", regle.kind)).status, 404);
		assert.equal((await appel(u, S, { methode: "PUT", cookie: camille, corps: { kind: "plante", ref: "tomate", etat: "repris" } })).status, 400, "avant manquant");
		assert.equal((await poser(leo, "tomate", "repris")).status, 403);
		assert.equal((await poser(tess, "tomate", "repris")).status, 403);
		assert.equal((await appel(u, S, { cookie: tess })).status, 403);
		assert.equal((await appel(u, S, { methode: "PUT", bearer: agent, corps: { kind: "plante", ref: "tomate", etat: "repris", avant: "" } })).status, 403);
		assert.equal((await appel(u, "/api/p/jardin/session", { cookie: camille })).corps.suivi, true);
		for (const c of [leo, tess]) assert.equal((await appel(u, "/api/p/jardin/session", { cookie: c })).corps.suivi, undefined);
	});

	test("fiche renommée : son état suit par anciennes_refs, et la prochaine pose le range sous la nouvelle ref", async () => {
		assert.equal((await poser(camille, "basilic", "a-reprendre")).status, 200);
		assert.equal((await publier(donneesWiki(d => {
			for (const t of d.tabs) for (const x of t.sections) for (const i of x.items) { if (i.id === "basilic" && i.kind === "plante") { i.id = "basilic-pourpre"; i.anciennes_refs = ["basilic"]; } if (i.links) i.links = i.links.filter((l: string[]) => !l[1].includes("basilic")); }
		}))).status, 201);
		const f = (await appel(u, S + "?fiches=1", { bearer: agent })).corps.fiches.find((x: any) => x.ref === "basilic-pourpre");
		assert.equal(f.etat, "a-reprendre"); assert.equal(f.nom, "Camille");
		assert.equal((await poser(maud, "basilic-pourpre", "repris", "a-reprendre")).status, 200);
		assert.deepEqual(Object.keys((await appel(u, S, { cookie: maud })).corps.entrees), ["plante:basilic-pourpre"]);
	});

	test("flux : événement « suivi » à la connexion et à chaque pose ; jamais à un testeur, ni dans sa page", async () => {
		const ouvrir = (cookie: string) => new Promise<{ t: () => string; fin: () => void }>((ok, ko) => { let t = ""; const r = http.get({ host: "127.0.0.1", port: s.port, path: "/api/p/jardin/flux", headers: { Cookie: cookie } }, res => { res.setEncoding("utf8"); res.on("data", c => t += c); res.on("error", () => { }); ok({ t: () => t, fin: () => r.destroy() }); }); r.on("error", ko); });
		const a = await ouvrir(leo), b = await ouvrir(tess);
		await poser(camille, "tomate", "repris"); await pause(300);
		assert.equal(a.t().split("event: suivi").length - 1, 2); assert.match(a.t(), /"plante:tomate":\{"etat":"repris"/);
		assert.ok(b.t().includes("event: instantane") && !b.t().includes("suivi"), b.t().slice(0, 300));
		a.fin(); b.fin();
	});

	test("redémarrage : l'état est relu du dépôt ; suivi.json non commité ou abîmé ne bloque pas le projet", async () => {
		const f = path.join(depotDe(donnees, "jardin"), "suivi.json");
		await s.arreter();
		fs.writeFileSync(f, "{ pas du json");
		s = await serveurTest(donnees); u = s.url;
		assert.equal((await appel(u, S, { cookie: maud })).corps.entrees["plante:tomate"].etat, "repris");
		assert.equal((await poser(maud, "tomate", "a-reprendre", "repris")).status, 200);
	});
});
