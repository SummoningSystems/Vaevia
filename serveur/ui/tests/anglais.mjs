// Interface, serveur et Wiki en anglais (25/12/2026), dans Edge (ou Chrome) sans fenêtre et réglé sur l'anglais : un projet
// dont toutes les données sont en anglais, donc tout mot français vu à l'écran vient de l'outil. Chaque vue est ouverte à
// 1280 et à 390 px (aucun débordement), ses menus et volets dépliés ; puis le Wiki, et le passage EN → FR → EN.
//   node serveur/ui/tests/anglais.mjs <dossier de sortie hors dépôt> <navigateur>
// Même cadre que wiki.mjs : serveur de test (WDD_TEST=1, port libre), PASS / FAIL, BILAN, captures ; code 1 si un FAIL.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import net from "node:net";

const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..", "..");
const [OUT, NAV] = process.argv.slice(2);
if (!OUT || !NAV) { console.error("usage : node serveur/ui/tests/anglais.mjs <dossier de sortie> <navigateur>"); process.exit(2); }
const SORTIE = path.join(path.resolve(OUT), "anglais"); fs.rmSync(SORTIE, { recursive: true, force: true }); fs.mkdirSync(SORTIE, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(cond, msg, extra) {
	if (cond) { pass++; console.log("PASS " + msg); }
	else { fail++; console.log("FAIL " + msg + (extra !== undefined ? "  :: " + JSON.stringify(extra).slice(0, 700) : "")); }
}
const port = await new Promise(r => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => r(p)); }); });
if (port === 8080) throw new Error("port 8080 refusé");
const U = `http://127.0.0.1:${port}`;
const env = { ...process.env, WDD_DONNEES: path.join(SORTIE, "donnees"), WDD_TEST: "1", WDD_PORT: String(port), WDD_HOTE: "127.0.0.1", WDD_URL: U, APPDATA: path.join(SORTIE, "a"), LOCALAPPDATA: path.join(SORTIE, "l") };
for (const k of ["WDD_URL_PAGES", "WDD_HTTPS", "WDD_UI", "WDD_SITE", "WDD_SAUVEGARDE", "WDD_LANGUE"]) delete env[k];
const serveur = spawn(process.execPath, [path.join(RACINE, "serveur", "src", "principal.ts")], { env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
await new Promise((r, ko) => { let t = ""; const f = setTimeout(() => ko(new Error("serveur pas démarré : " + t)), 30000); const l = b => { t += b; if (/à l'écoute sur/.test(t)) { clearTimeout(f); r(); } }; serveur.stdout.on("data", l); serveur.stderr.on("data", l); });

// Français : une lettre accentuée ou un mot courant. Les statuts et clés de données n'ont pas à paraître à l'écran.
const FRANCAIS = /[àâçéèêëîïôûùœÀÉÈÊ«»]|\b(?:le|la|les|un|une|des|du|et|ou|est|sont|pas|pour|dans|sur|avec|par|ce|cette|retours?|fiches?|onglets?|aucune?|tous|toutes|nouveau|pris|fait|refuse|ouvert|jeton|modifi|projets?|compte|membres?|lien|jours?|heures?|il y a|inconnue?)\b/i;
let nav;
async function appel(m, c, { corps, brut, cookie } = {}) {
	const h = { "Accept-Language": "en" }; if (corps || brut) h["Content-Type"] = "application/json"; if (cookie) h.Cookie = cookie; if (m !== "GET") h["X-WDD"] = "1";
	const r = await fetch(U + c, { method: m, headers: h, body: brut ?? (corps ? JSON.stringify(corps) : undefined) });
	const t = await r.text(); if (r.status >= 300) throw new Error(`${m} ${c} ${r.status} ${t.slice(0, 300)}`); return t ? JSON.parse(t) : null;
}
try {
	const P = "garden", iso = new Date().toISOString();
	const doc = (ref, extra = {}) => ({ kind: "plant", ref, name: ref, tab: "plants", anchor: "plants--" + ref, cat: "idee", text: "Something about " + ref, proposal: "", status: "nouveau", reply: "", replied: "", created: iso, updated: iso, by: "sam", codex: "", ...extra });
	const prep = await appel("POST", "/__test/preparer", { corps: { projet: P, titre: "Garden", comptes: [{ id: "alex", nom: "Alex", role: "admin" }, { id: "sam", nom: "Sam", role: "contributeur" }],
		retours: [{ id: "ra", donnees: doc("tomato") }, { id: "rb", donnees: doc("basil", { status: "question", reply: "Four or five leaves?", replied: iso }) }, { id: "rc", donnees: doc("basil", { status: "fait", reply: "Done (J1): 2 to 3 days.", replied: iso }) },
			{ id: "rd", donnees: doc("tomato", { status: "pris", reply: "Planned for J2.", replied: iso }) }, { id: "re", donnees: doc("tomato", { status: "refuse", reply: "Declined: too costly.", replied: iso }) }, { id: "rf", donnees: doc("pepper") }] } });
	const ck = prep.comptes[0].cookie;
	const IMG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==";
	// Pages rédigées : une page à relire, une contradiction, une question, un schéma, un sujet à écrire.
	const LONG = "A plant that dries out loses its flowers first, then its leaves. ".repeat(6);
	const PAGES = { id: "guide", label: "Understand", pages: true, sections: [{ id: "start", title: "Start", items: [
		{ id: "overview", kind: "guide", name: "Overview", subtitle: "Where to begin.", origine: "agent", page: "# Overview\n\n" + LONG + "^[src/a.ts:1] See [watering](watering.md) and [[Frost]].", sources: [{ ref: "src/a.ts:1" }] },
		{ id: "watering", kind: "guide", name: "Watering", origine: "agent", verifie: { date: "2026-12-01", commit: "abc1234" }, sources: [{ ref: "src/w.ts:1-4", etat: "changee" }, { ref: "README.md:2", etat: "absente" }],
			page: "---\nfeedback: [rc]\n---\n# Watering\n\n" + LONG + "^[src/w.ts:1-4]\n\n## How often\n\n" + LONG + "\n\n## When\n\nIn the morning. See [Tomato](#plants--tomato).\n\n## Why\n\n```mermaid\nflowchart TD\n  a[Dry] -->|water| b[Wet]\n```\n\n> [!CONTRADICTION] days\n> The code says 3. ^[src/w.ts:1-4] The README says 2. ^[README.md:2]\n\n> [!QUESTION] winter\n> Nothing says what happens in winter.\n\n> [!NOTE]\n> A note." }] }] };
	const donnees = (jours, extra) => ({ title: "Garden", generated: iso, kinds: { plant: "Plant", screen: "Screen", guide: "Page" }, suivi: { titre: "Takeover", etats: [["todo", "To take over"], ["done", "Taken over"]] },
		tabs: [PAGES, { id: "plants", label: "Plants", sections: [{ id: "all", title: "Plants", items: [
			{ id: "tomato", kind: "plant", name: "Tomato", statut: "specifie", origine: "equipe", image: IMG, image_grande: IMG, fields: [["Watering", jours], ["Height (cm)", 120]], links: [["Basil", "#plants--basil"]] },
			{ id: "basil", kind: "plant", name: "Basil", statut: "idee", origine: "agent", fields: [["Watering", "2 days"], ["Height (cm)", 30]], table: { head: ["Month", "Water"], rows: [["May", 2], ["June", 3]] } }, ...extra] }] },
			{ id: "screens", label: "Screens", galerie: true, sections: [{ id: "main", title: "Main", items: [{ id: "home", kind: "screen", name: "Home", image: IMG, image_grande: IMG, fields: [["Route", "/"]] }, { id: "settings", kind: "screen", name: "Settings" }] }] }] });
	await appel("PUT", `/api/p/${P}/notes/notes_2026-11-24.json`, { cookie: ck, corps: { title: "Feedback of 23/11", date: "2026-11-24", intro: "What changed.", milestones: { J1: "Watering" }, commits: { J1: "5dc2d9e" },
		changes: [{ id: "J1-w", milestone: "J1", subject: "Watering", before: "2 days", after: "3 days", theme: "Water" }], measures: [{ id: "measure-J1", label: "Losses", target: "target: fewer than 1", steps: [{ when: "Before", value: "3" }, { when: "After", value: "1" }] }],
		validations: [{ id: "J1-keep", milestone: "J1", text: "Keep 3 days between two waterings?" }] } });
	const pepper = { id: "pepper", kind: "plant", name: "Pepper", fields: [["Watering", "1 day"]] };
	await appel("POST", `/api/p/${P}/builds`, { brut: JSON.stringify(donnees("2 days", [pepper])), cookie: ck });
	const b2 = await appel("POST", `/api/p/${P}/builds`, { brut: JSON.stringify(donnees("3 days", [])), cookie: ck });
	ok(![b2.resume, ...b2.avertissements].some(x => FRANCAIS.test(x)), "build : résumé et avertissements en anglais", b2);
	for (const [titre, statut] of [["Water less", ""], ["Bigger pots", "prendre"]]) {
		const t = await appel("POST", `/api/p/${P}/tickets`, { corps: { titre, pages: ["plant:tomato"], retours: ["ra"], criteres: ["a test passes"], description: "Some **text**." }, cookie: ck });
		if (statut) await appel("POST", `/api/p/${P}/tickets/${t.id}/prendre`, { corps: { version: t.version }, cookie: ck }).catch(e => ok(false, "ticket pris", String(e.message)));
	}

	const profil = path.join(SORTIE, "profil"); fs.mkdirSync(profil);
	nav = spawn(NAV, ["--headless=new", "--disable-gpu", "--no-first-run", "--lang=en-US", "--accept-lang=en-US,en", "--remote-debugging-port=0", `--user-data-dir=${profil}`, "--window-size=1280,900", "--hide-scrollbars", "about:blank"], { stdio: "ignore", windowsHide: true });
	let ws; for (let i = 0; i < 150 && !ws; i++) { try { const [pp, c] = fs.readFileSync(path.join(profil, "DevToolsActivePort"), "utf8").split(/\r?\n/); if (pp && c) ws = `ws://127.0.0.1:${pp}${c}`; } catch { } await sleep(200); }
	const sock = new WebSocket(ws); await new Promise((r, ko) => { sock.onopen = r; sock.onerror = ko; });
	let n = 0; const att = new Map();
	sock.onmessage = e => { const m = JSON.parse(String(e.data)); if (m.id && att.has(m.id)) { const a = att.get(m.id); att.delete(m.id); m.error ? a.ko(new Error(m.error.message)) : a.ok(m.result || {}); } };
	const cdp = (method, params = {}, sessionId) => new Promise((r, ko) => { const id = ++n; att.set(id, { ok: r, ko }); sock.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
	const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
	const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
	const s = (m, p) => cdp(m, p, sessionId);
	await s("Page.enable"); await s("Runtime.enable");
	await s("Emulation.setLocaleOverride", { locale: "en-US" }).catch(() => { });
	await s("Page.addScriptToEvaluateOnNewDocument", { source: `window.__err=[];addEventListener("error",e=>__err.push(String(e.message)));document.addEventListener("securitypolicyviolation",e=>__err.push("csp "+e.violatedDirective));` });
	const ev = async x => { const r = await s("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description || "")); return r.result.value; };
	const attendre = async (x, ms = 8000) => { const fin = Date.now() + ms; while (Date.now() < fin) { if (await ev(x).catch(() => false)) return true; await sleep(100); } return false; };
	const capture = async nom => { const x = await s("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(SORTIE, nom + ".png"), Buffer.from(x.data, "base64")); };
	const largeur = async l => { if (l) await s("Emulation.setDeviceMetricsOverride", { width: l, height: 844, deviceScaleFactor: 1, mobile: l < 500 }); else await s("Emulation.clearDeviceMetricsOverride"); await sleep(200); };
	// Tous les textes de la page, même masqués : nœuds de texte, titres au survol, libellés d'accessibilité, exemples de champ.
	const textes = () => ev(`(() => { const r = new Set(), hors = n => { for (let e = n; e; e = e.parentElement) if (/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(e.tagName) || e.lang === "fr" && e !== document.documentElement) return true; return false; };
		const w = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT); while (w.nextNode()) { const t = w.currentNode.nodeValue.replace(/\\s+/g, " ").trim(); if (t && !hors(w.currentNode.parentElement)) r.add(t); }
		for (const e of document.querySelectorAll("[title],[aria-label],[placeholder],[alt]")) if (!hors(e)) for (const a of ["title", "aria-label", "placeholder", "alt"]) { const t = e.getAttribute(a); if (t) r.add(a + ": " + t); }
		return [...r]; })()`);
	const verifier = async nom => {
		const t = (await textes()).filter(x => FRANCAIS.test(x));
		ok(!t.length, nom + " : aucun mot français", t);
		ok(await ev(`document.documentElement.lang`) === "en", nom + " : <html lang=\"en\">");
		await capture(nom + "-1280");
		await largeur(390); const w = await ev(`document.documentElement.scrollWidth`); ok(w <= 390, nom + " : pas de débordement à 390 px", w); await capture(nom + "-390"); await largeur(0);
	};
	const tout = `for (const d of document.querySelectorAll("details:not([open])")) d.open = true; 0`;

	// Sans session : l'écran de connexion.
	await s("Page.navigate", { url: U + "/" });
	await attendre(`document.body.dataset.charge === "1" || !!document.querySelector("form")`); await ev(tout); await sleep(200); await verifier("connexion");
	await s("Page.navigate", { url: `${U}/__test/connexion?projet=${P}&compte=alex&role=admin&nom=Alex&suite=/` });
	ok(await attendre(`document.body.dataset.vue === "accueil" && document.body.dataset.charge === "1"`), "accueil ouvert");
	const vues = [["accueil", "#/"], ["admin", "#/admin"], ["retours", `#/p/${P}/retours`], ["kanban", `#/p/${P}/kanban`], ["ticket", `#/p/${P}/t/T-1`], ["ticket-pris", `#/p/${P}/t/T-2`], ["membres", `#/p/${P}/membres`], ["appairage", "#/appairage"], ["introuvable", "#/nowhere"]];
	for (const [nom, hash] of vues) {
		await ev(`location.hash = ${JSON.stringify(hash)}; 0`); await sleep(300);
		await attendre(`document.body.dataset.charge === "1"`, 5000); await sleep(300); await ev(tout); await sleep(200);
		await verifier(nom);
	}
	// Boîtes de dialogue et menus : chaque bouton qui n'écrit rien sur le serveur.
	for (const [nom, hash, bouton] of [["nouveau-ticket", `#/p/${P}/kanban`, /^\+? ?New ticket/], ["nouveau-projet", "#/admin", /New project|Create a project/], ["traiter", `#/p/${P}/retours`, /^Process the feedback/]]) {
		await ev(`location.hash = ${JSON.stringify(hash)}; 0`); await sleep(500); await attendre(`document.body.dataset.charge === "1"`, 5000);
		const clic = await ev(`(() => { const b = [...document.querySelectorAll("button")].find(b => ${bouton}.test(b.textContent.trim()) && b.getClientRects().length); if (b) b.click(); return !!b; })()`);
		if (clic) { await sleep(500); await ev(tout); await verifier(nom); await ev(`document.querySelectorAll("dialog[open]").forEach(d => d.close()); 0`); } else console.log("NOTE " + nom + " : bouton absent");
	}
	ok(!(await ev(`window.__err`)).length, "méta-interface : ni erreur ni CSP", await ev(`window.__err`));

	// Le Wiki : chaque onglet, une fiche avec ses retours, le tiroir.
	await s("Page.navigate", { url: `${U}/p/${P}/` });
	ok(await attendre(`!!document.querySelector("#fb-fab:not([hidden])") && !!document.querySelector(".fb-btn")`), "Wiki chargé, retours branchés"); await sleep(400);
	for (const id of await ev(`[...document.querySelectorAll("#tabs [data-tab-btn]")].map(b => b.dataset.tabBtn)`)) { await ev(`document.getElementById(${JSON.stringify("t-" + id)}).click(); 0`); await sleep(150); await ev(tout); await verifier("wiki-" + id); }
	await ev(`location.hash = "#guide--watering"; 0`); await sleep(400); await ev(tout); await verifier("wiki-page");
	ok(await ev(`/must be reread|reread/i.test(document.querySelector("#guide--watering .pg-perimee").textContent) && !!document.querySelector('#guide--watering .contradiction')`), "page rédigée : alerte et contradiction en anglais");
	await ev(`document.getElementById("t-plants").click(); document.querySelector('[data-fb-kind="plant"][data-fb-id="basil"] .fb-btn').click(); 0`); await sleep(300); await verifier("wiki-tiroir");
	await ev(`document.getElementById("fb-all-top").click(); 0`); await sleep(300); await verifier("wiki-tous");
	await ev(`document.getElementById("fb-close").click(); { const z = document.querySelector("#plants--tomato img"); if (z) z.click(); } 0`); await sleep(300); await verifier("wiki-image");
	ok(!(await ev(`window.__err`)).length, "Wiki : ni erreur ni CSP", await ev(`window.__err`));

	// Passage au français depuis le bandeau, puis retour à l'anglais depuis la méta-interface : le choix est retenu partout.
	await s("Page.navigate", { url: `${U}/p/${P}/` }); await attendre(`!!document.querySelector('#wdd-bandeau [data-onglet="langue"]')`);
	ok(await ev(`document.querySelector('#wdd-bandeau [data-onglet="langue"]').textContent.trim()`) === "FR", "bandeau : lien FR"); await ev(`document.querySelector('#wdd-bandeau [data-onglet="langue"]').click(); 0`);
	ok(await attendre(`document.documentElement.lang === "fr" && /Accueil/.test(document.getElementById("wdd-bandeau").textContent) && !!document.querySelector(".fb-btn") && location.search === ""`), "bandeau : la page passe en français");
	await s("Page.navigate", { url: `${U}/#/` });
	ok(await attendre(`document.body.dataset.charge === "1" && document.documentElement.lang === "fr" && document.getElementById("autre-langue").textContent === "EN"`), "le choix vaut aussi pour la méta-interface");
	await ev(`document.getElementById("autre-langue").click(); 0`);
	ok(await attendre(`document.body.dataset.charge === "1" && document.documentElement.lang === "en"`), "bouton EN : retour à l'anglais");
	await cdp("Browser.close").catch(() => { });
} catch (e) { ok(false, "ERREUR " + (e.stack || e)); }
finally {
	try { nav && nav.kill(); } catch { }
	serveur.kill(); await sleep(500);
	console.log(`BILAN anglais : ${pass} PASS, ${fail} FAIL`);
	process.exit(fail ? 1 : 0);
}
