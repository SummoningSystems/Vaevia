// Retours du projet : tableau filtrable (statut, sorte, auteur, texte), sélection multiple → « Créer un ticket », et
// pour chaque retour les tickets qui le citent. Mis à jour en direct (flux) sans perdre filtres ni sélection. En tête,
// le bandeau « Traitement » (traitement.js).
import { tr, pl } from "./langue.js";
import { h, remplacer, options, date, court } from "./dom.js";
import { STATUTS_RETOUR, LIBELLE_STATUT_RETOUR, zoneMessage } from "./commun.js";
import { ecouter, ticketsDuRetour } from "./projet.js";
import { dialogueNouveauTicket } from "./nouveau-ticket.js";
import { bandeauTraitement } from "./traitement.js";

const filtres = { statut: "", sorte: "", auteur: "", texte: "" };

// Depuis l'Accueil (« n retours en attente », « n questions ») : la liste s'ouvre filtrée sur ce statut, les autres filtres remis à zéro.
export function filtrerRetoursSur(statut) { Object.assign(filtres, { statut, sorte: "", auteur: "", texte: "" }); }

export function vueRetours(racine, app) {
	const p = app.projet;
	app.titre(tr("Retours"));
	const choisis = new Set();
	const msg = zoneMessage();
	const fStatut = h("select", { id: "r-statut" });
	const fSorte = h("select", { id: "r-sorte" });
	const fAuteur = h("select", { id: "r-auteur" });
	const fTexte = h("input", { type: "search", id: "r-texte", value: filtres.texte, autocomplete: "off" });
	const compte = h("p", { class: "aide", role: "status" });
	const creer = h("button", { type: "button", class: "principal", disabled: true, on: { click: creerTicket } }, tr("Créer un ticket"));
	creer.hidden = p.moi.role === "lecteur";
	const tousCase = h("input", { type: "checkbox", id: "r-tous", "aria-label": tr("Tout sélectionner (retours affichés)") });
	const corps = h("tbody");
	const table = h("table", { class: "tableau retours", dataset: { role: "retours" } },
		h("caption", { class: "invisible" }, tr("Retours du projet")),
		h("thead", null, h("tr", null,
			// Libellé : agrandit la zone cliquable ; son texte ne se voit que sous 40 rem, où le reste de l'en-tête est masqué.
			h("th", { scope: "col" }, h("label", { class: "case-sel" }, tousCase, h("span", { class: "tout-libelle", "aria-hidden": "true" }, tr("Tout sélectionner")))),
			h("th", { scope: "col" }, tr("Élément")), h("th", { scope: "col" }, tr("Statut")), h("th", { scope: "col" }, tr("Texte")),
			h("th", { scope: "col" }, tr("Auteur")), h("th", { scope: "col" }, tr("Date")), h("th", { scope: "col" }, tr("Tickets")))),
		corps);
	const traitement = bandeauTraitement(p);
	remplacer(racine,
		h("div", { class: "barre" }, h("h1", { tabindex: "-1" }, tr("Retours")), creer),
		traitement.el,
		h("div", { class: "filtres", role: "group", "aria-label": tr("Filtres") },
			h("div", { class: "champ ligne" }, h("label", { for: "r-statut" }, tr("Statut")), fStatut),
			h("div", { class: "champ ligne" }, h("label", { for: "r-sorte" }, tr("Sorte")), fSorte),
			h("div", { class: "champ ligne" }, h("label", { for: "r-auteur" }, tr("Auteur")), fAuteur),
			h("div", { class: "champ ligne" }, h("label", { for: "r-texte" }, tr("Texte")), fTexte)),
		compte, msg, h("div", { class: "defile" }, table), exporter(p));
	for (const [el, k] of [[fStatut, "statut"], [fSorte, "sorte"], [fAuteur, "auteur"]]) el.addEventListener("change", () => { filtres[k] = el.value; dessiner(); });
	fTexte.addEventListener("input", () => { filtres.texte = fTexte.value; dessiner(); });
	tousCase.addEventListener("change", () => {
		for (const r of visibles()) tousCase.checked ? choisis.add(r.id) : choisis.delete(r.id);
		dessiner();
	});

	function tous() { return p.retours ? [...p.retours.values()].sort((a, b) => String(b.donnees.created).localeCompare(String(a.donnees.created))) : []; }
	function visibles() {
		const t = filtres.texte.trim().toLowerCase();
		return tous().filter(r => {
			const d = r.donnees;
			if (filtres.statut && d.status !== filtres.statut) return false;
			if (filtres.sorte && d.kind !== filtres.sorte) return false;
			if (filtres.auteur && d.by !== filtres.auteur) return false;
			if (t && ![d.text, d.name, d.ref, d.reply, d.proposal].some(x => String(x || "").toLowerCase().includes(t))) return false;
			return true;
		});
	}

	async function creerTicket() {
		const liste = tous().filter(r => choisis.has(r.id)).reverse();
		if (!liste.length) return;
		if (liste.length > 50) { msg.dire(tr("50 retours au plus par ticket."), "erreur"); return; }
		const id = await dialogueNouveauTicket(p, liste);
		if (id) { choisis.clear(); app.naviguer(`#/p/${p.id}/t/${id}`); }
	}

	function dessiner() {
		const focus = document.activeElement && racine.contains(document.activeElement) ? document.activeElement.id : null;
		if (!p.retours) { remplacer(corps, h("tr", null, h("td", { colspan: "7", class: "chargement", role: "status" }, tr("Chargement des retours…")))); return; }
		const t = tous();
		const uniques = k => [...new Set(t.map(r => r.donnees[k]).filter(Boolean))].sort();
		// Filtre gardé d'un autre projet : remis à « Toutes » / « Tous » s'il n'a plus de valeur ici.
		if (filtres.sorte && !uniques("kind").includes(filtres.sorte)) filtres.sorte = "";
		if (filtres.auteur && !uniques("by").includes(filtres.auteur)) filtres.auteur = "";
		remplacer(fStatut, options([["", tr("Tous")], ...STATUTS_RETOUR], filtres.statut));
		remplacer(fSorte, options([["", tr("Toutes")], ...uniques("kind").map(k => [k, k])], filtres.sorte));
		remplacer(fAuteur, options([["", tr("Tous")], ...uniques("by").map(k => [k, app.nomCompte(k)])], filtres.auteur));
		for (const id of [...choisis]) if (!p.retours.has(id)) choisis.delete(id);
		const v = visibles();
		remplacer(corps, v.length ? v.map(ligne) : h("tr", null, h("td", { colspan: "7", class: "vide" }, tr("Aucun retour."))));
		tousCase.checked = v.length > 0 && v.every(r => choisis.has(r.id));
		remplacer(compte, tr`${v.length} retour${pl(v.length)} affiché${pl(v.length)} sur ${t.length} · ${choisis.size} sélectionné${pl(choisis.size)}`);
		creer.disabled = !choisis.size;
		if (focus && document.activeElement !== document.getElementById(focus)) { const el = document.getElementById(focus); if (el) el.focus(); }
		document.body.dataset.charge = "1";
	}

	function ligne(r) {
		const d = r.donnees;
		const cb = h("input", { type: "checkbox", id: "sel-" + r.id, checked: choisis.has(r.id), dataset: { id: r.id }, "aria-label": tr`Sélectionner le retour sur ${d.name || d.ref}` });
		cb.addEventListener("change", () => { cb.checked ? choisis.add(r.id) : choisis.delete(r.id); dessiner(); });
		const ancre = d.anchor ? "#" + encodeURIComponent(d.anchor) : "";
		const cites = ticketsDuRetour(p, r.id);
		return h("tr", { dataset: { id: r.id } },
			h("td", null, h("label", { class: "case-sel" }, cb)),
			h("td", { "data-label": tr("Élément") }, h("a", { href: `/p/${encodeURIComponent(p.id)}/${ancre}`, target: "_blank", rel: "noopener" }, d.name || d.ref), h("span", { class: "sorte" }, " · " + d.kind)),
			h("td", { "data-label": tr("Statut") }, h("span", { class: "badge retour-" + d.status }, LIBELLE_STATUT_RETOUR[d.status] || d.status)),
			h("td", { "data-label": tr("Texte"), class: "texte-retour" }, court(d.text, 300), d.reply ? h("span", { class: "reponse" }, tr("Réponse : ") + court(d.reply, 200)) : null),
			h("td", { "data-label": tr("Auteur") }, app.nomCompte(d.by)),
			h("td", { "data-label": tr("Date") }, date(d.created)),
			h("td", { "data-label": tr("Tickets"), dataset: { role: "tickets-cites" } }, cites.length ? cites.map((x, i) => [i ? ", " : "", h("a", { href: `#/p/${p.id}/t/${x.id}` }, x.id)]) : "—"));
	}

	dessiner();
	const d = ecouter(p, raison => { if (raison === "retours" || raison === "tickets") dessiner(); });
	return () => { d(); traitement.demonter(); };
}

// Étape 3.9, I4 et E5 : exports du projet (CSV pour un tableur, séparateur « ; » ; JSON), téléchargés avec la session.
// Le journal d'audit : mainteneur ou admin seulement (le serveur le vérifie aussi).
function exporter(p) {
	const base = `/api/p/${encodeURIComponent(p.id)}/export/`;
	const lien = (quoi, fmt) => h("a", { href: base + quoi + "." + fmt, download: "", dataset: { role: `export-${quoi}-${fmt}` } }, fmt.toUpperCase());
	const ligne = (quoi, libelle) => h("li", null, libelle, tr(" : "), lien(quoi, "csv"), " · ", lien(quoi, "json"));
	const m = p.moi.role === "mainteneur" || p.moi.role === "admin";
	return h("details", { class: "exports", dataset: { role: "exports" } },
		h("summary", null, tr("Exporter")),
		h("ul", { class: "liste" },
			ligne("retours", tr("Retours (tous, avec réponses, auteurs et build commenté)")),
			ligne("tickets", tr("Tickets")),
			ligne("approbations", tr("Approbations des points « À valider » (qui, quand, quel build)")),
			m ? ligne("journal", tr("Journal d'audit du projet")) : null),
		h("p", { class: "aide" }, tr("Le CSV s'ouvre dans un tableur (séparateur « ; »). Une cellule qui commencerait par = + - ou @ y reçoit une apostrophe : aucune formule ne s'exécute. Une approbation est le « Validé » d'un mainteneur ou d'un admin ; celui d'un contributeur reste un avis.")));
}
