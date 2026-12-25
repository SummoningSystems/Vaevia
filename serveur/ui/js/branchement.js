// Bloc « Brancher un dépôt de code » de l'écran du projet (Kanban), pour un mainteneur ou un admin seulement (étape
// 3.5, § 8.4, D1). La phrase exacte à dire à son agent de code : elle nomme le serveur de retours, le projet, la CLI
// « outil » et sa commande de départ (un agent neuf ne comprend pas « Branche ce dépôt sur le serveur <URL> » seul).
// Adresse : celle de l'hôte principal (GET /api/moi, champ url : WDD_URL, ou déduite de Host), sinon l'origine de la
// page. Copier : navigator.clipboard, sinon le texte est sélectionné (Ctrl+C). Replié ou ouvert : retenu par projet
// dans ce navigateur (localStorage, s'il marche ; sinon ouvert).
// Mise à jour de la CLI (07/12/2026) : une fois le dépôt branché, la ligne d'installation ne se voyait plus nulle part.
// Le bloc donne aussi la phrase à dire à l'agent pour mettre à jour la CLI de son poste (vaevia update, ou la ligne
// de <url>/vaevia pour une CLI d'avant la 0.4.0, qui n'a pas cette commande), relire la méthode et proposer de
// refaire le cadrage du Wiki ; et le lien vers <url>/vaevia, où se trouve la ligne.
import { tr } from "./langue.js";
import { h, copier } from "./dom.js";

export function phraseMiseAJour(url) {
	return `Update the vaevia CLI on this machine from ${url}: run vaevia update (if that command is unknown, run once the install line given by ${url}/vaevia), reread vaevia method, then compare the wiki with § 4 and propose redoing the wiki framing.`;
}

export function phraseBranchement(url, projet) {
	return `Connect this repo to the feedback server ${url} (project ${projet}) with the vaevia CLI: run vaevia method and follow § 0 (if vaevia is missing: ${url}/vaevia).`;
}

const CLE = "wdd-branchement-replie";
function replies() {
	try { const l = JSON.parse(localStorage.getItem(CLE) || "[]"); return new Set(Array.isArray(l) ? l : []); } catch { return new Set(); }
}
function retenir(projet, replie) {
	try {
		const s = replies();
		if (replie) s.add(projet); else s.delete(projet);
		localStorage.setItem(CLE, JSON.stringify([...s]));
	} catch { }
}

function selectionner(el) {
	const s = window.getSelection();
	if (!s) return;
	const r = document.createRange();
	r.selectNodeContents(el);
	s.removeAllRanges();
	s.addRange(r);
}

export function blocBranchement(p, app) {
	const brute = app.moi && app.moi.url;
	const url = typeof brute === "string" && /^https?:\/\/[^/\s]+$/.test(brute) ? brute : location.origin;
	// Une phrase et son bouton Copier ; rôles : phrase-<r>, copier-<r>, et l'état (etat-copie pour le branchement).
	const aCopier = (phrase, r, etatRole) => {
		const texte = h("p", { class: "phrase", dataset: { role: "phrase-" + r } }, phrase);
		const etat = h("span", { class: "aide", role: "status", dataset: { role: etatRole } });
		const bouton = h("button", { type: "button", dataset: { role: "copier-" + r }, on: { click: async () => {
			selectionner(texte);
			etat.textContent = await copier(phrase) ? tr("Copié.") : tr("Sélectionné : copie avec Ctrl+C.");
		} } }, tr("Copier"));
		return [texte, h("div", { class: "actions" }, bouton, etat)];
	};
	const lien = h("a", { href: url + "/vaevia", target: "_blank", rel: "noopener", dataset: { role: "lien-installation" } }, url + "/vaevia");
	const bloc = h("details", { class: "branchement", dataset: { role: "branchement" } },
		h("summary", null, tr("Brancher un dépôt de code · mettre à jour la CLI")),
		h("p", null, tr("Dis à ton agent de code (Claude Code, Codex…), ouvert dans le dossier du dépôt :")),
		...aCopier(phraseBranchement(url, p.id), "branchement", "etat-copie"),
		h("p", { class: "aide" }, tr("Il faut la CLI « vaevia » dans le PATH du poste du code : la ligne d'installation de "), lien, tr(" l'installe et l'y ajoute.")),
		h("p", null, tr("Mettre à jour la CLI d'un poste déjà branché (sa méthode et ses recettes comprises), puis le Wiki :")),
		...aCopier(phraseMiseAJour(url), "mise-a-jour", "etat-copie-mise-a-jour"),
		h("p", { class: "aide" }, tr("Une CLI récente prévient d'elle-même quand le serveur en a une plus récente. Une CLI d'avant la 0.4.0 ne sait pas se mettre à jour : l'agent relance une fois la ligne de la page ci-dessus, ou toi dans un terminal du poste.")));
	bloc.open = !replies().has(p.id);
	bloc.addEventListener("toggle", () => retenir(p.id, !bloc.open));
	return bloc;
}
