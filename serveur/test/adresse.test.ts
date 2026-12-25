// Adresse du serveur (25/12/2026) : en http simple (WDD_URL en http://, un seul hôte), la machine peut changer d'adresse
// sous le serveur. Se connecter par la nouvelle doit marcher sans toucher à WDD_URL ; un autre site reste refusé.
import { test, describe, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { dossierTemp, nettoyer, serveurTest } from "./aide.ts";
import { urlPour, origineHote } from "../src/config.ts";
import type { Config } from "../src/config.ts";
import type { Serveur } from "../src/principal.ts";

// Host choisi (fetch le remplace par celui de l'URL : node:http).
function poster(port: number, host: string, origin: string): Promise<{ status: number; message: string }> {
	const corps = JSON.stringify({ nom: "Personne", mot_de_passe: "un-mot-de-passe" });
	return new Promise((ok, ko) => {
		const r = http.request({ host: "127.0.0.1", port, method: "POST", path: "/api/connexion", headers: { Host: host, Origin: origin, "X-WDD": "1", "Content-Type": "application/json", "Content-Length": Buffer.byteLength(corps) } }, res => {
			let t = ""; res.setEncoding("utf8"); res.on("data", c => t += c); res.on("end", () => ok({ status: res.statusCode || 0, message: JSON.parse(t).message || "" }));
		});
		r.on("error", ko); r.end(corps);
	});
}

describe("http simple : WDD_URL ne suit pas l'adresse de la machine", () => {
	let donnees: string, s: Serveur;
	before(async () => { donnees = dossierTemp("adresse"); s = await serveurTest(donnees, { url: "http://192.0.2.10:8080" }); });
	after(async () => { await s.arreter(); nettoyer(donnees); });

	test("connexion par WDD_URL, une autre IP ou un nom : l'Origin passe (401 : compte inconnu) ; un autre site : 403", async () => {
		// Derrière une redirection, Host peut différer de WDD_URL : WDD_URL reste acceptée.
		assert.equal((await poster(s.port, "interne:8080", "http://192.0.2.10:8080")).status, 401, "WDD_URL");
		assert.equal((await poster(s.port, "192.0.2.77:8080", "http://192.0.2.77:8080")).status, 401, "nouvelle IP");
		assert.equal((await poster(s.port, "Serveur.Exemple:8080", "http://serveur.exemple:8080")).status, 401, "nom, casse ignorée");
		for (const o of ["https://mechant.example", "http://192.0.2.77:9090", "https://192.0.2.77:8080", "null"]) {
			const r = await poster(s.port, "192.0.2.77:8080", o);
			assert.equal(r.status, 403, o);
			assert.match(r.message, /Origin refusé.*http:\/\/192\.0\.2\.10:8080/);
		}
	});

	test("la ligne d'installation de la CLI suit l'IP par laquelle on arrive", async () => {
		const t = await new Promise<string>((ok, ko) => http.get({ host: "127.0.0.1", port: s.port, path: "/vaevia", headers: { Host: "192.0.2.77:8080" } }, res => { let x = ""; res.on("data", c => x += c); res.on("end", () => ok(x)); }).on("error", ko));
		assert.ok(t.includes("http://192.0.2.77:8080/vaevia/installer.mjs") && !t.includes("192.0.2.10"), t);
	});
});

describe("ce que l'adresse vue ne change pas", () => {
	const c = (o: Partial<Config>) => ({ url: "", urlPages: "", https: false, ...o }) as Config;
	test("https, hôte des pages, proxy HTTPS : WDD_URL seule", async () => {
		assert.equal(urlPour(c({ url: "https://retours.exemple" }), "192.0.2.77"), "https://retours.exemple");
		assert.equal(urlPour(c({ url: "http://192.0.2.10:8080", urlPages: "http://pages.exemple" }), "192.0.2.77:8080"), "http://192.0.2.10:8080");
		assert.equal(urlPour(c({ url: "http://192.0.2.10:8080", https: true }), "192.0.2.77:8080"), "http://192.0.2.10:8080");
		const d = dossierTemp("adresse-https"), s = await serveurTest(d, { url: "https://retours.exemple" });
		try { assert.equal((await poster(s.port, "192.0.2.77:8080", "http://192.0.2.77:8080")).status, 403); }
		finally { await s.arreter(); nettoyer(d); }
	});
	test("un nom choisi reste dans les liens ; ni bouclage ni Host douteux n'y entrent", () => {
		assert.equal(urlPour(c({ url: "http://vaevia.lan:8080" }), "192.0.2.77:8080"), "http://vaevia.lan:8080");
		for (const h of ["127.0.0.1:8080", "[::1]:8080", "localhost:8080", "serveur:8080", "192.0.2.7\"><b>", "a@192.0.2.7", undefined])
			assert.equal(urlPour(c({ url: "http://192.0.2.10:8080" }), h), "http://192.0.2.10:8080", String(h));
		assert.equal(urlPour(c({ url: "http://192.0.2.10:8080" }), "[2001:db8::1]:8080"), "http://[2001:db8::1]:8080");
		assert.equal(urlPour(c({}), "poste:9000"), "http://poste:9000");
		assert.equal(origineHote("a/b"), "");
	});
});
