// Mot de passe d'un compte (30/11/2026, src/mot-de-passe.ts) : choix et changement (PUT /api/moi/mot-de-passe),
// connexion (POST /api/connexion), limite des essais, homonymes, invitation avec mot de passe, administration
// (retrait, renommage, nomination comme admin), montée de version d'une base d'avant.
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { appel, dossierTemp, nettoyer, serveurTest, projet, session } from "./aide.ts";
import type { Serveur } from "../src/principal.ts";
import { Freins, empreinteMotDePasse, verifierMotDePasse, normaliserNom } from "../src/mot-de-passe.ts";

const cookieDe = (r: { entetes: Headers }): string => {
	const c = r.entetes.get("set-cookie") || "";
	const m = /wdd_session=([^;]+)/.exec(c);
	return m ? "wdd_session=" + m[1] : "";
};
const connexion = (u: string, nom: string, mdp: string, o: { xwdd?: boolean; origin?: string } = {}) =>
	appel(u, "/api/connexion", { corps: { nom, mot_de_passe: mdp }, entetes: o.xwdd === false ? {} : { "X-WDD": "1" }, origin: o.origin });
const choisir = (u: string, cookie: string, corps: Record<string, unknown>) => appel(u, "/api/moi/mot-de-passe", { cookie, methode: "PUT", corps });

describe("mot de passe : empreinte, nom, freins", () => {
	test("empreinte scrypt salée : vérifie le bon, refuse le mauvais et l'illisible", async () => {
		const e1 = await empreinteMotDePasse("Tomates du jardin"), e2 = await empreinteMotDePasse("Tomates du jardin");
		assert.match(e1, /^scrypt\$16384\$8\$1\$/);
		assert.notEqual(e1, e2, "sel différent à chaque fois");
		assert.equal(await verifierMotDePasse("Tomates du jardin", e1), true);
		assert.equal(await verifierMotDePasse("tomates du jardin", e1), false);
		assert.equal(await verifierMotDePasse("x", "pas une empreinte"), false);
		assert.equal(await verifierMotDePasse("x".repeat(201), e1), false);
	});
	test("nom comparé sans casse ni espaces en trop", () => {
		assert.equal(normaliserNom("  Maud   Leroy "), normaliserNom("maud leroy"));
		assert.equal(normaliserNom("Élise"), normaliserNom("élise"));
	});
	test("freins : 5 échecs libres par nom, puis une attente qui double ; 30 par adresse", () => {
		const f = new Freins(), t0 = 1_000_000;
		for (let i = 0; i < 4; i++) f.echec("nom:a", "ip1", t0 + i);
		assert.equal(f.attente("nom:a", "ip1", t0 + 10), 0);
		f.echec("nom:a", "ip1", t0 + 10);
		assert.equal(f.attente("nom:a", "ip1", t0 + 10), 5000);
		f.echec("nom:a", "ip1", t0 + 20);
		assert.equal(f.attente("nom:a", "ip1", t0 + 20), 10000);
		assert.equal(f.attente("nom:b", "ip2", t0 + 20), 0, "un autre nom, d'une autre adresse : libre");
		assert.equal(f.attente("nom:a", "ip1", t0 + 16 * 60 * 1000), 0, "15 minutes après : oublié");
		f.reussite("nom:a");
		for (let i = 0; i < 30; i++) f.echec("nom:x" + i, "ip9", t0 + i);
		assert.ok(f.attente("nom:neuf", "ip9", t0 + 100) > 0, "30 échecs d'une même adresse : elle attend");
	});
});

describe("mot de passe : API", () => {
	let s: Serveur, donnees: string, u: string;
	before(async () => { donnees = dossierTemp("mdp"); s = await serveurTest(donnees); u = s.url; await projet(u, "jardin"); });
	after(async () => { await s.arreter(); nettoyer(donnees); });
	// Sessions du compte ouvertes il y a une heure : plus « fraîches », le mot de passe actuel est alors exigé.
	const vieillir = (compte: string) => {
		const db = new DatabaseSync(path.join(donnees, "outil.sqlite"));
		try { db.prepare("UPDATE sessions SET cree = ? WHERE compte = ?").run(new Date(Date.now() - 3600_000).toISOString(), compte); } finally { db.close(); }
	};

	test("choisir, se connecter, changer ; autres sessions fermées ; /api/moi le dit", async () => {
		const c1 = await session(u, "jardin", "maud", "contributeur", "Maud Leroy");
		const c2 = await session(u, "jardin", "maud", "contributeur");
		assert.equal((await appel(u, "/api/moi", { cookie: c1 })).corps.compte.mot_de_passe, false);
		assert.equal((await choisir(u, c1, { nouveau: "court" })).status, 400, "moins de 8 caractères");
		const r = await choisir(u, c1, { nouveau: "jardin-2026" });
		assert.equal(r.status, 200); assert.equal(r.corps.sessions_fermees, 1);
		assert.equal((await appel(u, "/api/moi", { cookie: c2 })).status, 401, "l'autre session est fermée");
		assert.equal((await appel(u, "/api/moi", { cookie: c1 })).corps.compte.mot_de_passe, true, "la courante reste");
		// Connexion : nom sans casse, espaces en trop.
		const l = await connexion(u, "  maud LEROY ", "jardin-2026");
		assert.equal(l.status, 200); assert.equal(l.corps.compte.id, "maud");
		const c3 = cookieDe(l);
		assert.match(l.entetes.get("set-cookie") || "", /HttpOnly; SameSite=Strict/);
		assert.equal((await appel(u, "/api/moi", { cookie: c3 })).corps.compte.id, "maud");
		// Changer depuis une session ancienne : l'actuel est exigé, et doit être le bon.
		vieillir("maud");
		assert.equal((await choisir(u, c3, { nouveau: "nouveau-secret" })).status, 400);
		assert.equal((await choisir(u, c3, { nouveau: "nouveau-secret", actuel: "faux-secret" })).status, 403);
		assert.equal((await choisir(u, c3, { nouveau: "nouveau-secret", actuel: "jardin-2026" })).status, 200);
		assert.equal((await connexion(u, "Maud Leroy", "jardin-2026")).status, 401, "l'ancien ne vaut plus");
		assert.equal((await connexion(u, "Maud Leroy", "nouveau-secret")).status, 200);
		const adm = await session(u, "jardin", "adm", "admin", "Admin");
		const actions = (await appel(u, "/api/admin/journal", { cookie: adm })).corps.entrees.map((e: { action: string }) => e.action);
		for (const a of ["mot de passe défini", "mot de passe changé", "connexion par mot de passe"]) assert.ok(actions.includes(a), a);
	});

	test("refus : même réponse pour un nom inconnu et un mauvais mot de passe ; X-WDD et Origin exigés", async () => {
		const c = await session(u, "jardin", "paul", "contributeur", "Paul");
		assert.equal((await choisir(u, c, { nouveau: "paul-secret-1" })).status, 200);
		const a = await connexion(u, "Paul", "mauvais-secret"), b = await connexion(u, "Personne", "mauvais-secret");
		assert.equal(a.status, 401); assert.equal(b.status, 401);
		assert.equal(a.corps.message, b.corps.message);
		assert.equal(a.entetes.get("set-cookie"), null);
		assert.equal((await connexion(u, "Paul", "paul-secret-1", { xwdd: false })).status, 403, "sans X-WDD");
		assert.equal((await connexion(u, "Paul", "paul-secret-1", { origin: "https://mechant.example" })).status, 403, "Origin d'un autre site");
		assert.equal((await appel(u, "/api/connexion", { brut: "nom=Paul&mot_de_passe=paul-secret-1", entetes: { "X-WDD": "1", "Content-Type": "application/x-www-form-urlencoded" } })).status, 400, "JSON seulement");
		assert.equal((await connexion(u, "Paul", "paul-secret-1")).status, 200);
	});

	test("trop d'essais : 429 avec l'attente, même avec le bon mot de passe", async () => {
		const c = await session(u, "jardin", "lea", "contributeur", "Léa");
		assert.equal((await choisir(u, c, { nouveau: "lea-secret-1" })).status, 200);
		for (let i = 0; i < 5; i++) assert.equal((await connexion(u, "Léa", "faux-" + i + "-xxxx")).status, 401);
		const r = await connexion(u, "léa", "lea-secret-1");
		assert.equal(r.status, 429); assert.ok(r.corps.attente >= 1);
	});

	test("compte désactivé : connexion refusée", async () => {
		const adm = await session(u, "jardin", "adm", "admin", "Admin");
		const c = await session(u, "jardin", "zoe", "contributeur", "Zoé");
		assert.equal((await choisir(u, c, { nouveau: "zoe-secret-1" })).status, 200);
		assert.equal((await appel(u, "/api/admin/comptes/zoe", { cookie: adm, methode: "PATCH", corps: { desactive: true } })).status, 200);
		assert.equal((await connexion(u, "Zoé", "zoe-secret-1")).status, 403);
	});

	test("homonymes : un seul mot de passe par nom ; renommer vers un nom pris est refusé", async () => {
		const adm = await session(u, "jardin", "adm", "admin", "Admin");
		const a = await session(u, "jardin", "jean1", "contributeur", "Jean");
		const b = await session(u, "jardin", "jean2", "contributeur", "jean");
		assert.equal((await choisir(u, a, { nouveau: "jean-secret-1" })).status, 409, "deux comptes « Jean »");
		assert.equal((await appel(u, "/api/admin/comptes/jean2", { cookie: adm, methode: "PATCH", corps: { nom: "Jean B" } })).status, 200);
		assert.equal((await choisir(u, a, { nouveau: "jean-secret-1" })).status, 200);
		assert.equal((await appel(u, "/api/admin/comptes/jean2", { cookie: adm, methode: "PATCH", corps: { nom: "JEAN" } })).status, 409, "vers le nom d'un compte à mot de passe");
		assert.equal((await choisir(u, b, { nouveau: "jean-secret-2" })).status, 200, "Jean B : son propre nom");
		assert.equal((await appel(u, "/api/admin/comptes/jean1", { cookie: adm, methode: "PATCH", corps: { nom: "Jean B" } })).status, 409);
		// Un homonyme sans mot de passe arrivé ensuite (invitation) : Jean garde le sien et peut le changer.
		const lien = (await appel(u, "/api/admin/invitations", { cookie: adm, corps: { projet: "jardin", role: "lecteur" } })).corps.lien;
		assert.equal((await appel(u, lien, { brut: "nom=JEAN", entetes: { "Content-Type": "application/x-www-form-urlencoded" } })).status, 303);
		assert.equal((await choisir(u, a, { nouveau: "jean-secret-3" })).status, 200, "Jean change son mot de passe malgré l'homonyme");
		assert.equal((await connexion(u, "jean", "jean-secret-3")).status, 200, "et se connecte : un seul « Jean » a un mot de passe");
	});

	test("essais simultanés : la limite tient (comptés avant le calcul)", async () => {
		const c = await session(u, "jardin", "tom", "contributeur", "Tom");
		assert.equal((await choisir(u, c, { nouveau: "tom-secret-1" })).status, 200);
		const r = await Promise.all(Array.from({ length: 12 }, (_, i) => connexion(u, "Tom", "faux-secret-" + i)));
		assert.ok(r.filter(x => x.status === 429).length >= 6, "au plus 5 essais libres : " + r.map(x => x.status).join(","));
	});

	test("administration : liste, retrait du mot de passe ; nommé admin, son mot de passe est retiré", async () => {
		const adm = await session(u, "jardin", "adm", "admin", "Admin");
		const c = await session(u, "jardin", "ines", "mainteneur", "Inès");
		assert.equal((await choisir(u, c, { nouveau: "ines-secret-1" })).status, 200);
		const liste = (await appel(u, "/api/admin/comptes", { cookie: adm })).corps.comptes;
		assert.equal(liste.find((x: { id: string }) => x.id === "ines").mot_de_passe, true);
		assert.equal((await appel(u, "/api/admin/comptes/ines/mot-de-passe", { cookie: c, methode: "DELETE" })).status, 403, "pas un admin");
		assert.equal((await appel(u, "/api/admin/comptes/ines/mot-de-passe", { cookie: adm, methode: "DELETE" })).status, 204);
		assert.equal((await appel(u, "/api/admin/comptes/ines/mot-de-passe", { cookie: adm, methode: "DELETE" })).status, 404);
		assert.equal((await connexion(u, "Inès", "ines-secret-1")).status, 401);
		// Nommé admin : un mot de passe choisi avant (peut-être par un mainteneur, via un lien de reconnexion) est retiré.
		assert.equal((await choisir(u, c, { nouveau: "ines-secret-2" })).status, 200);
		const p = await appel(u, "/api/admin/comptes/ines", { cookie: adm, methode: "PATCH", corps: { admin: true } });
		assert.equal(p.status, 200); assert.equal(p.corps.mot_de_passe_retire, true); assert.equal(p.corps.compte.mot_de_passe, false);
		assert.equal((await connexion(u, "Inès", "ines-secret-2")).status, 401);
	});

	test("agent (jeton) : ni mot de passe ni /api/moi", async () => {
		const adm = await session(u, "jardin", "adm", "admin", "Admin");
		const jeton = (await appel(u, "/api/admin/jetons", { cookie: adm, corps: { projet: "jardin", nom: "Agent" } })).corps.jeton;
		assert.equal((await appel(u, "/api/moi/mot-de-passe", { bearer: jeton, methode: "PUT", corps: { nouveau: "agent-secret" } })).status, 403);
		assert.equal((await appel(u, "/api/moi/mot-de-passe", { methode: "PUT", corps: { nouveau: "anonyme-secret" } })).status, 401);
	});

	test("invitation : mot de passe facultatif ; refus rendu dans le formulaire, invitation non consommée", async () => {
		const adm = await session(u, "jardin", "adm", "admin", "Admin");
		const lien = (await appel(u, "/api/admin/invitations", { cookie: adm, corps: { projet: "jardin", role: "contributeur" } })).corps.lien;
		const page = await appel(u, lien);
		assert.match(page.texte, /name="mot_de_passe" type="password"/); assert.match(page.texte, /autocomplete="new-password"/);
		assert.doesNotMatch(page.texte, /non chiffrée/, "127.0.0.1 : rien ne passe sur le réseau");
		const form = (corps: string) => appel(u, lien, { brut: corps, entetes: { "Content-Type": "application/x-www-form-urlencoded" } });
		const court = await form("nom=Hugo&mot_de_passe=court");
		assert.equal(court.status, 400); assert.match(court.entetes.get("content-type") || "", /text\/html/);
		assert.match(court.texte, /role="alert"/); assert.match(court.texte, /value="Hugo"/);
		const pris = await form("nom=Admin&mot_de_passe=hugo-secret-1");
		assert.equal(pris.status, 409); assert.match(pris.texte, /déjà celui d&#39;un autre compte/);
		const ok = await form("nom=Hugo&mot_de_passe=hugo-secret-1");
		assert.equal(ok.status, 303, "invitation acceptée après les refus");
		const l = await connexion(u, "hugo", "hugo-secret-1");
		assert.equal(l.status, 200);
		// Sans mot de passe : comme avant.
		const lien2 = (await appel(u, "/api/admin/invitations", { cookie: adm, corps: { projet: "jardin", role: "lecteur" } })).corps.lien;
		const r2 = await appel(u, lien2, { brut: "nom=Iris&mot_de_passe=", entetes: { "Content-Type": "application/x-www-form-urlencoded" } });
		assert.equal(r2.status, 303);
		assert.equal((await appel(u, "/api/moi", { cookie: cookieDe(r2) })).corps.compte.mot_de_passe, false);
	});

	test("page 401 du Wiki : invite à se connecter depuis l'accueil", async () => {
		const r = await appel(u, "/p/jardin/?wdd_r=1");
		assert.equal(r.status, 401); assert.match(r.texte, /Connexion requise/); assert.match(r.texte, /href="\/"/);
	});
});

describe("mot de passe : HTTP sur le réseau", () => {
	test("invitation : avertissement « non chiffrée » quand WDD_URL est en HTTP hors de la machine", async () => {
		const donnees = dossierTemp("mdp-http");
		const s = await serveurTest(donnees, { url: "http://192.0.2.10:8080" });
		try {
			await projet(s.url, "jardin");
			const adm = await session(s.url, "jardin", "adm", "admin", "Admin");
			const lien = (await appel(s.url, "/api/admin/invitations", { cookie: adm, corps: { projet: "jardin", role: "lecteur" } })).corps.lien;
			assert.match((await appel(s.url, lien)).texte, /non chiffrée \(HTTP\)/);
		} finally { await s.arreter(); nettoyer(donnees); }
	});
});

describe("mot de passe : derrière Caddy (WDD_HTTPS)", () => {
	test("la limite par adresse suit X-Forwarded-For : 30 échecs d'un poste ne ralentissent pas les autres", async () => {
		const donnees = dossierTemp("mdp-proxy");
		const s = await serveurTest(donnees, { https: true });
		try {
			const essai = (nom: string, ip: string) => appel(s.url, "/api/connexion", { corps: { nom, mot_de_passe: "mauvais-secret" }, entetes: { "X-WDD": "1", "X-Forwarded-For": ip } });
			for (let i = 0; i < 30; i++) assert.equal((await essai("nom" + i, "198.51.100.1")).status, 401);
			assert.equal((await essai("autre", "198.51.100.1")).status, 429, "le poste qui a raté 30 fois attend");
			assert.equal((await essai("autre", "203.0.113.5, 198.51.100.2")).status, 401, "un autre poste (dernière adresse) : pas ralenti");
		} finally { await s.arreter(); nettoyer(donnees); }
	});
});

describe("mot de passe : base d'avant", () => {
	test("une base sans la table mots_de_passe s'ouvre et la crée", async () => {
		const donnees = dossierTemp("mdp-avant");
		let s = await serveurTest(donnees);
		try {
			await projet(s.url, "jardin");
			await session(s.url, "jardin", "maud", "contributeur", "Maud");
			await s.arreter();
			const db = new DatabaseSync(path.join(donnees, "outil.sqlite"));
			db.exec("DROP TABLE mots_de_passe"); db.close();
			s = await serveurTest(donnees);
			const c = await session(s.url, "jardin", "maud", "contributeur", "Maud");
			assert.equal((await choisir(s.url, c, { nouveau: "maud-secret-1" })).status, 200);
			assert.equal((await connexion(s.url, "Maud", "maud-secret-1")).status, 200);
		} finally { await s.arreter(); nettoyer(donnees); }
	});
});
