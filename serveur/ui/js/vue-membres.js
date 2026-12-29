// Membres du projet (mainteneur ou admin) : rôles, liens de reconnexion (étape 3.5, § 2.4), invitations (création, lien
// à copier, annulation), jetons d'agent (création avec affichage unique de la valeur, origine, expiration, révocation),
// réglages (disciplines, url_commit, qui peut lancer le traitement des retours), notifications par webhook (étape 3.7, I1).
import { tr } from "./langue.js";
import { h, remplacer, champ, options, date, copier } from "./dom.js";
import { lire, ecrire, seg } from "./api.js";
import { ROLES, LIBELLE_ROLE, zoneMessage, confirmer, estMainteneur, nomPersonne, libelleInvitation } from "./commun.js";
import { relireReglages } from "./projet.js";

const JOUR = 24 * 3600 * 1000;
// Réglage « traitement » (étape 3.5, § 5.1) : qui lance « Traiter les retours ».
const TRAITEMENTS = [["personne", tr("Personne (désactivé)")], ["mainteneur", tr("Les mainteneurs et les admins")], ["contributeur", tr("Les contributeurs, les mainteneurs et les admins")]];

export function vueMembres(racine, app) {
	const p = app.projet;
	app.titre(tr("Membres"));
	const base = `/api/p/${seg(p.id)}`;
	if (!estMainteneur(p.moi)) {
		remplacer(racine, h("h1", { tabindex: "-1" }, tr("Membres")), h("p", null, tr("Cette page est réservée aux mainteneurs du projet et aux admins.")));
		document.body.dataset.charge = "1";
		return;
	}
	const mMembres = zoneMessage(), mInv = zoneMessage(), mJet = zoneMessage(), mReg = zoneMessage();
	const corpsMembres = h("tbody"), listeInv = h("ul", { class: "liste", dataset: { role: "invitations" } });
	const corpsJetons = h("tbody");
	const nouvelleInv = h("div", { dataset: { role: "invitation-creee" } });
	const nouveauJeton = h("div", { dataset: { role: "jeton-cree" } });
	const nouvelleReco = h("div", { dataset: { role: "reconnexion-creee" } });

	// --- Invitation --------------------------------------------------------------------------------------------
	const invRole = h("select", { id: "inv-role" }, options([...ROLES, ["testeur", tr("Testeur externe")]], "contributeur"));
	const invDuree = h("select", { id: "inv-duree" }, options([["1", tr("1 jour")], ["7", tr("7 jours")], ["30", tr("30 jours")]], "7"));
	// Étape 3.9, E2 : testeur externe : onglets du Wiki qu'il verra (cases du dernier build) et durée de son accès.
	let ongletsWiki = [];
	const invOnglets = h("div", { class: "cases", dataset: { role: "inv-onglets" } });
	const invJours = h("select", { id: "inv-jours" }, options([["7", tr("7 jours")], ["14", tr("14 jours")], ["30", tr("30 jours")], ["90", tr("90 jours")]], "14"));
	const blocTesteur = h("fieldset", { hidden: true, dataset: { role: "inv-testeur" } }, h("legend", null, tr("Testeur externe")),
		h("p", { class: "aide" }, tr("Il ne verra que ces onglets du Wiki (une page construite pour lui, sans notes ni anciennes versions) et ses propres retours : ni ceux des autres, ni le Kanban, ni les membres. Son accès s'arrête seul à la fin de la durée.")),
		invOnglets, champ(tr("Accès pendant"), invJours, tr("Compté à partir de l'ouverture du lien. Prolongeable dans la liste des membres.")));
	const dessinerOnglets = () => remplacer(invOnglets, ongletsWiki.length
		? ongletsWiki.map(o => h("label", { class: "case" }, h("input", { type: "checkbox", value: o.id, dataset: { onglet: o.id } }), " ", o.label,
			o.pages ? h("span", { class: "aide", dataset: { role: "onglet-interne" } }, tr(" · pages internes : elles expliquent comment le projet marche, fichiers compris")) : ""))
		: h("p", { class: "aide" }, tr("Publie d'abord le Wiki : les onglets à ouvrir se choisissent dans sa dernière version.")));
	invRole.addEventListener("change", () => { blocTesteur.hidden = invRole.value !== "testeur"; });
	const formInv = h("form", { class: "formulaire compact", dataset: { role: "form-invitation" } },
		h("div", { class: "rangee" }, champ(tr("Rôle"), invRole), champ(tr("Valable"), invDuree)),
		blocTesteur,
		h("div", { class: "actions" }, h("button", { type: "submit", class: "principal" }, tr("Créer une invitation"))));
	formInv.addEventListener("submit", async e => {
		e.preventDefault();
		mInv.effacer();
		try {
			const testeur = invRole.value === "testeur";
			const corps = { role: invRole.value, expire: new Date(Date.now() + Number(invDuree.value) * JOUR - 60000).toISOString(),
				...(testeur ? { onglets: [...invOnglets.querySelectorAll("input:checked")].map(c => c.value), jours: Number(invJours.value) } : {}) };
			if (testeur && !corps.onglets.length) { mInv.dire(tr("Coche au moins un onglet du Wiki pour le testeur."), "erreur"); return; }
			const r = await ecrire("POST", base + "/invitations", corps);
			const quoi = testeur ? tr` Il verra : ${r.onglets.map(o => (ongletsWiki.find(x => x.id === o) || { label: o }).label).join(", ")}, pendant ${r.jours} jours après l'ouverture du lien.` : "";
			remplacer(nouvelleInv, boiteSecret(tr("Lien d'invitation"), r.url, tr`Envoie ce lien à la personne invitée (${LIBELLE_ROLE[r.role]}). Il marche une seule fois, jusqu'au ${date(r.expire)}.${quoi}`, "lien-invitation"));
			chargerMembres();
		} catch (err) { mInv.dire(err.message, "erreur"); }
	});

	// --- Jeton ---------------------------------------------------------------------------------------------------
	const jetNom = h("input", { type: "text", id: "jet-nom", required: true, maxlength: "60", value: tr("Agent"), autocomplete: "off" });
	const jetRole = h("select", { id: "jet-role" }, options([["agent", tr("Agent")], ["mainteneur", tr("Mainteneur (import, sans fermeture)")], ["publieur", tr("Publieur (CI : publier le Wiki, rien d'autre)")], ["clone", tr("Clone (git clone du dépôt de design, lecture seule)")], ["retour", tr("Retour (application : créer des retours en ton nom, rien d'autre)")]], "agent"));
	const formJet = h("form", { class: "formulaire compact", dataset: { role: "form-jeton" } },
		h("div", { class: "rangee" }, champ(tr("Nom"), jetNom), champ(tr("Rôle du jeton"), jetRole)),
		h("div", { class: "actions" }, h("button", { type: "submit", class: "principal" }, tr("Créer un jeton"))));
	formJet.addEventListener("submit", async e => {
		e.preventDefault();
		mJet.effacer();
		try {
			const r = await ecrire("POST", base + "/jetons", { nom: jetNom.value.trim(), role: jetRole.value });
			// Étape 3.9, A6 : un jeton « clone » sert de mot de passe à git clone (utilisateur libre).
			const aide = r.role === "retour" ? tr`Copie-le maintenant : il ne sera plus jamais affiché. Il ne sert qu'à envoyer des retours en ton nom depuis une application (POST …/retours/app, voir docs/retours-depuis-une-application.md) : il ne lit rien. Pour un testeur, préfère l'appairage depuis l'application (son propre jeton).`
				: r.role === "clone" ? tr`Copie-le maintenant : il ne sera plus jamais affiché. C'est le mot de passe de : git clone ${location.origin}/git/${p.id}.git (utilisateur : n'importe lequel). Lecture seule : il ne sert qu'à cloner et récupérer le dépôt de design.`
				: tr`Copie-le maintenant : il ne sera plus jamais affiché. Ce qu'il écrit est signé « ${nomPersonne({ nom: r.nom, pour: r.pour })} ». Donne-le à l'agent par OUTIL_JETON.`;
			remplacer(nouveauJeton, boiteSecret(tr`Jeton « ${r.nom} »`, r.jeton, aide, "valeur-jeton"));
			chargerJetons();
		} catch (err) { mJet.dire(err.message, "erreur"); }
	});

	// --- Réglages ------------------------------------------------------------------------------------------------
	const lignesDisc = h("ol", { class: "disciplines", dataset: { role: "disciplines" } });
	const urlCommit = h("input", { type: "url", id: "reg-url", value: p.reglages.url_commit || "", placeholder: "https://git.exemple/{depot}/commit/{hash}", autocomplete: "off" });
	const traitement = h("select", { id: "reg-traitement" }, options(TRAITEMENTS, p.reglages.traitement || "mainteneur"));
	// Étape 3.9 : plafond d'une vague (G4), traitement lancé par l'envoi d'une série (G3).
	const plafond = h("input", { type: "number", id: "reg-plafond", min: "0", max: "500", step: "1", value: String(p.reglages.plafond_vague || 0), inputmode: "numeric" });
	const serieAuto = h("input", { type: "checkbox", id: "reg-serie", checked: !!p.reglages.traitement_serie });
	const ajoutDisc = h("button", { type: "button", on: { click: () => { lignesDisc.append(ligneDiscipline("", "")); lignesDisc.lastChild.querySelector("input").focus(); } } }, tr("Ajouter une discipline"));
	const formReg = h("form", { class: "formulaire", dataset: { role: "form-reglages" } },
		h("fieldset", null, h("legend", null, tr("Disciplines (couloirs du Kanban)")), lignesDisc, ajoutDisc),
		champ(tr("Lien des commits"), urlCommit, tr("Gabarit avec {hash} et, si besoin, {depot}. http ou https. Vide : hash sans lien.")),
		champ(tr("Qui peut lancer le traitement"), traitement, tr("Bouton « Traiter les retours » des vues Kanban et Retours : un agent en veille sur le poste du code traite les retours. Un admin le peut toujours, sauf avec « Personne ».")),
		champ(tr("Plafond d'une vague"), plafond, tr("Retours traités au plus par une demande ; les autres attendent la suivante (0 : sans plafond). Évite qu'une grosse vague atteigne le délai, et borne son coût.")),
		h("div", { class: "champ ligne" }, serieAuto, h("label", { for: "reg-serie" }, tr("Lancer le traitement à l'envoi d'une série de retours")),
			h("p", { class: "aide" }, tr("Si un agent est en veille et qu'aucune demande n'est active. Chaque série a alors un coût d'agent ; l'agent travaille dans la copie de travail du développeur."))),
		mReg, h("div", { class: "actions" }, h("button", { type: "submit", class: "principal" }, tr("Enregistrer les réglages"))));
	function ligneDiscipline(nom, libelle) {
		const n = h("input", { type: "text", value: nom, pattern: "[a-z0-9\\-]{1,30}", maxlength: "30", "aria-label": tr("Nom technique"), placeholder: tr("nom"), autocomplete: "off", dataset: { role: "disc-nom" } });
		const l = h("input", { type: "text", value: libelle, maxlength: "40", "aria-label": tr("Libellé"), placeholder: tr("Libellé"), autocomplete: "off", dataset: { role: "disc-libelle" } });
		const li = h("li", { class: "rangee" }, n, l);
		const deplacer = d => { const autre = d < 0 ? li.previousElementSibling : li.nextElementSibling; if (autre) { d < 0 ? autre.before(li) : autre.after(li); n.focus(); } };
		li.append(
			h("button", { type: "button", "aria-label": tr("Monter"), on: { click: () => deplacer(-1) } }, "↑"),
			h("button", { type: "button", "aria-label": tr("Descendre"), on: { click: () => deplacer(1) } }, "↓"),
			h("button", { type: "button", "aria-label": tr("Retirer"), on: { click: () => { li.remove(); ajoutDisc.focus(); } } }, tr("Retirer")));
		return li;
	}
	function remplirReglages() {
		remplacer(lignesDisc, p.reglages.disciplines.map(d => ligneDiscipline(d.nom, d.libelle)));
		urlCommit.value = p.reglages.url_commit || "";
		traitement.value = p.reglages.traitement || "mainteneur";
		plafond.value = String(p.reglages.plafond_vague || 0);
		serieAuto.checked = !!p.reglages.traitement_serie;
	}
	formReg.addEventListener("submit", async e => {
		e.preventDefault();
		mReg.effacer();
		const disciplines = [...lignesDisc.children].map(li => ({ nom: li.querySelector("[data-role=disc-nom]").value.trim(), libelle: li.querySelector("[data-role=disc-libelle]").value.trim() }))
			.filter(d => d.nom || d.libelle).map(d => ({ nom: d.nom, libelle: d.libelle || d.nom }));
		try {
			const r = await ecrire("PUT", base + "/reglages", { disciplines, url_commit: urlCommit.value.trim(), traitement: traitement.value, plafond_vague: Math.max(0, Math.min(500, Math.floor(Number(plafond.value) || 0))), traitement_serie: serieAuto.checked });
			await relireReglages(p);
			remplirReglages();
			mReg.dire(r && r.inchange ? tr("Rien à changer.") : tr("Réglages enregistrés."), "succes");
		} catch (err) {
			const t = err.corps && Array.isArray(err.corps.tickets) && err.corps.tickets.length ? tr` (tickets : ${err.corps.tickets.join(", ")})` : "";
			mReg.dire(err.message + t, "erreur");
		}
	});

	// --- Forge du code (étape 3.9, I3) : webhook entrant. « T-12 » dans un message de commit attache le commit au ticket.
	const blocForge = h("div", { dataset: { role: "forge" } });
	const mForge = zoneMessage(), secretForge = h("div", { dataset: { role: "forge-secret" } });
	async function chargerForge() {
		try {
			const f = await lire(base + "/forge");
			const creer = h("button", { type: "button", class: f.actif ? null : "principal", dataset: { role: "forge-creer" }, on: { click: async () => {
				if (f.actif && !await confirmer(tr("Remplacer le secret ? La forge refusera ses envois tant que tu n'y auras pas collé le nouveau."), tr("Remplacer"), true)) return;
				try { const r = await ecrire("POST", base + "/forge"); remplacer(secretForge, boiteSecret(tr("Secret du webhook"), r.secret, tr`Copie-le maintenant : il ne sera plus jamais affiché. Dans la forge : webhook « push », adresse ${r.url}, type JSON, et ce secret (GitHub, Gitea, Forgejo : « Secret » ; GitLab : « Secret token »).`, "forge-secret-valeur")); chargerForge(); }
				catch (err) { mForge.dire(err.message, "erreur"); }
			} } }, f.actif ? tr("Remplacer le secret") : tr("Créer le webhook"));
			const retirer = f.actif ? h("button", { type: "button", class: "danger", on: { click: async () => {
				if (!await confirmer(tr("Retirer le webhook de la forge ? Ses envois seront refusés."), tr("Retirer"), true)) return;
				try { await ecrire("DELETE", base + "/forge"); remplacer(secretForge); mForge.dire(tr("Webhook retiré."), "succes"); chargerForge(); } catch (err) { mForge.dire(err.message, "erreur"); }
			} } }, tr("Retirer")) : null;
			remplacer(blocForge,
				h("p", { class: "aide" }, tr("La forge (GitHub, Gitea, Forgejo, GitLab) envoie ses push ici. Un « T-12 » dans le message d'un commit attache ce commit au ticket T-12, comme « vaevia tickets commit ». Rien n'est fermé : la fermeture reste un geste humain, « fixes T-12 » compris.")),
				h("p", { dataset: { role: "forge-etat" } }, f.actif ? [tr`Adresse : `, h("code", null, f.url), tr`. Dernier envoi : ${f.dernier ? date(f.dernier) + " (" + f.dernier_resultat + ")" : tr("aucun")}.`] : tr("Aucun webhook pour l'instant.")),
				mForge, secretForge, h("div", { class: "actions" }, creer, retirer));
		} catch (err) { remplacer(blocForge, h("p", { class: "message erreur" }, err.message)); }
	}

	// --- Notifications (étape 3.7, I1) ------------------------------------------------------------------------------
	// Rien ne part sans réglage. L'adresse n'est jamais relue (le serveur n'en rend que l'hôte) : la laisser vide garde
	// celle qui est enregistrée.
	const mNotif = zoneMessage(), secretNotif = h("div", { dataset: { role: "secret-notif" } });
	const EVTS = [["retour", tr("Nouveaux retours")], ["question", tr("Questions de l'agent")], ["revue", tr("Tickets en revue")], ["traitement", tr("Traitements finis ou échoués")], ["build", tr("Wiki publié")]];
	const nUrl = h("input", { type: "url", id: "notif-url", autocomplete: "off", spellcheck: "false", placeholder: "https://…" });
	const nFormat = h("select", { id: "notif-format" }, options([["discord", "Discord"], ["slack", "Slack"], ["teams", "Teams"], ["json", tr("JSON signé (HMAC)")]], "discord"));
	const nContenu = h("select", { id: "notif-contenu" }, options([["titre", tr("Nombres et lien seulement")], ["complet", tr("Avec les noms et des extraits des retours")]], "titre"));
	const nRythme = h("select", { id: "notif-rythme" }, options([["chaque", tr("À chaque événement (regroupés quelques secondes)")], ["quotidien", tr("Un résumé par jour")]], "chaque"));
	const nActif = h("input", { type: "checkbox", id: "notif-actif", checked: true });
	const nEvts = EVTS.map(([k, l]) => h("label", { class: "case" }, h("input", { type: "checkbox", value: k, checked: true, dataset: { role: "notif-evt" } }), " ", l));
	const nEtat = h("p", { class: "aide", dataset: { role: "notif-etat" } });
	const nEssai = h("button", { type: "button", dataset: { role: "notif-essai" } }, tr("Envoyer un essai"));
	const nRetirer = h("button", { type: "button", class: "danger", dataset: { role: "notif-retirer" } }, tr("Retirer"));
	const formNotif = h("form", { class: "formulaire", dataset: { role: "form-notifications" } },
		champ(tr("Adresse du webhook"), nUrl, tr("Discord, Slack, Teams, ou tout service qui reçoit du JSON. https seulement. Elle contient un secret : elle n'est jamais réaffichée ; vide = garder celle enregistrée.")),
		h("div", { class: "rangee" }, champ(tr("Format"), nFormat), champ(tr("Contenu"), nContenu), champ(tr("Rythme"), nRythme)),
		h("fieldset", null, h("legend", null, tr("Événements")), ...nEvts),
		h("label", { class: "case" }, nActif, tr(" Actives")),
		h("p", { class: "aide" }, tr("Le texte d'un retour part chez un service tiers seulement avec « Avec les noms et des extraits ». Rien ne part tant que ce bloc n'est pas enregistré.")),
		nEtat, mNotif, secretNotif,
		h("div", { class: "actions" }, h("button", { type: "submit", class: "principal" }, tr("Enregistrer les notifications")), nEssai, nRetirer));
	function montrerNotif(e) {
		nRetirer.hidden = nEssai.hidden = !e.configure;
		if (!e.configure) { nEtat.textContent = tr("Aucune notification : rien ne sort du serveur pour ce projet."); return; }
		nFormat.value = e.format; nContenu.value = e.contenu; nRythme.value = e.rythme; nActif.checked = e.actif;
		for (const c of formNotif.querySelectorAll("[data-role=notif-evt]")) c.checked = e.evenements.includes(c.value);
		nUrl.placeholder = tr`enregistrée : ${e.origine || "https://" + e.hote}/…`;
		const d = e.dernier;
		nEtat.textContent = tr`Vers ${e.hote}${e.actif ? "" : tr(" (désactivées)")}.` + (d ? tr` Dernier envoi le ${date(d.quand)} : ${d.ok ? tr("réussi") : tr("échoué (") + d.message + ")"}.` : tr(" Aucun envoi pour l'instant."));
	}
	async function chargerNotif() { try { montrerNotif(await lire(base + "/notifications")); } catch (err) { mNotif.dire(err.message, "erreur"); } }
	formNotif.addEventListener("submit", async e => {
		e.preventDefault(); mNotif.effacer(); remplacer(secretNotif);
		const corps = { format: nFormat.value, contenu: nContenu.value, rythme: nRythme.value, actif: nActif.checked, evenements: [...formNotif.querySelectorAll("[data-role=notif-evt]")].filter(c => c.checked).map(c => c.value) };
		if (nUrl.value.trim()) corps.url = nUrl.value.trim();
		try {
			const r = await ecrire("PUT", base + "/notifications", corps);
			nUrl.value = ""; montrerNotif(r);
			mNotif.dire(tr("Notifications enregistrées."), "succes");
			if (r.secret) remplacer(secretNotif, boiteSecret(tr("Secret de signature (format JSON)"), r.secret, tr("En-tête X-WDD-Signature : sha256=HMAC-SHA256(secret, corps). Montré une seule fois."), "secret-signature"));
		} catch (err) { mNotif.dire(err.message, "erreur"); }
	});
	nEssai.addEventListener("click", async () => {
		mNotif.dire(tr("Envoi de l'essai…"));
		try { const r = await ecrire("POST", base + "/notifications/essai", {}); mNotif.dire(r.ok ? tr`Essai reçu (${r.message}).` : tr`Essai échoué : ${r.message}.`, r.ok ? "succes" : "erreur"); }
		catch (err) { mNotif.dire(err.message, "erreur"); }
		chargerNotif();
	});
	nRetirer.addEventListener("click", async () => {
		if (!await confirmer(tr("Retirer les notifications de ce projet ?"), tr("Retirer"), true)) return;
		try { await ecrire("DELETE", base + "/notifications"); mNotif.dire(tr("Notifications retirées."), "succes"); } catch (err) { mNotif.dire(err.message, "erreur"); }
		chargerNotif();
	});

	remplacer(racine,
		h("h1", { tabindex: "-1" }, tr("Membres")),
		h("section", { "aria-labelledby": "s-membres" }, h("h2", { id: "s-membres" }, tr("Membres et rôles")), mMembres, nouvelleReco,
			h("div", { class: "defile" }, h("table", { class: "tableau", dataset: { role: "membres" } },
				h("thead", null, h("tr", null, h("th", { scope: "col" }, tr("Nom")), h("th", { scope: "col" }, tr("Rôle")), h("th", { scope: "col" }, tr("Depuis")), h("th", { scope: "col" }, tr("Actions")))),
				corpsMembres))),
		h("section", { "aria-labelledby": "s-inv" }, h("h2", { id: "s-inv" }, tr("Invitations")), formInv, mInv, nouvelleInv,
			h("h3", null, tr("En attente")), listeInv),
		h("section", { "aria-labelledby": "s-jet" }, h("h2", { id: "s-jet" }, tr("Jetons d'agent")),
			h("p", { class: "aide" }, tr("Un jeton a pour propriétaire le compte qui le crée. Il ne vaut jamais plus que ce compte.")),
			formJet, mJet, nouveauJeton,
			h("div", { class: "defile" }, h("table", { class: "tableau", dataset: { role: "jetons" } },
				h("thead", null, h("tr", null, h("th", { scope: "col" }, tr("Nom")), h("th", { scope: "col" }, tr("Rôle")), h("th", { scope: "col" }, tr("Propriétaire")), h("th", { scope: "col" }, "Origine"), h("th", { scope: "col" }, tr("Créé")), h("th", { scope: "col" }, tr("Expire")), h("th", { scope: "col" }, tr("État")))),
				corpsJetons))),
		h("section", { "aria-labelledby": "s-reg" }, h("h2", { id: "s-reg" }, tr("Réglages du projet")), formReg),
		h("section", { "aria-labelledby": "s-notif" }, h("h2", { id: "s-notif" }, tr("Notifications")), formNotif),
		h("section", { "aria-labelledby": "s-forge" }, h("h2", { id: "s-forge" }, tr("Forge du code")), blocForge));
	remplirReglages();
	chargerNotif();
	chargerForge();

	async function chargerMembres() {
		try {
			const r = await lire(base + "/membres");
			app.retenirMembres(r.membres);
			ongletsWiki = Array.isArray(r.onglets_wiki) ? r.onglets_wiki : [];
			if (!invOnglets.querySelector("input:checked")) dessinerOnglets();
			remplacer(corpsMembres, r.membres.map(m => {
				const moi = m.compte === p.moi.id;
				// Choisir un rôle ne l'écrit pas : il faut « Changer ». Sous Windows, Chromium émet « change » à chaque
				// flèche sur une liste fermée ; une flèche changeait donc le rôle tout de suite.
				const bloque = moi && p.moi.role !== "admin";
				const sel = h("select", { "aria-label": tr`Rôle de ${m.nom}`, disabled: bloque, dataset: { compte: m.compte, cle: "role-" + m.compte } }, options(m.role === "testeur" ? [["testeur", tr("Testeur externe")], ...ROLES] : ROLES, m.role));
				// Étape 3.9, E2 : un testeur : ses onglets, la fin de son accès, et « Prolonger » (14 jours à partir d'aujourd'hui).
				const t = m.testeur;
				const infoTesteur = t ? h("div", { class: "aide", dataset: { role: "testeur-info", compte: m.compte } },
					tr`Onglets : ${t.onglets.map(o => (ongletsWiki.find(x => x.id === o) || { label: o }).label).join(", ") || tr("aucun")} · ${t.fini ? tr("accès fini le") : tr("jusqu'au")} ${date(t.fin)} `,
					h("button", { type: "button", dataset: { role: "prolonger", compte: m.compte }, on: { click: async () => {
						mMembres.effacer();
						try { const x = await ecrire("PUT", `${base}/membres/${seg(m.compte)}`, { onglets: t.onglets, jours: 14 }); mMembres.dire(tr`${m.nom} : accès jusqu'au ${date(x.testeur.fin)}.`, "succes"); }
						catch (err) { mMembres.dire(err.message, "erreur"); }
						chargerMembres();
					} } }, tr("Prolonger de 14 jours"))) : null;
				const changer = h("button", { type: "button", disabled: true, "aria-label": tr`Changer le rôle de ${m.nom}`, dataset: { role: "changer-role", compte: m.compte } }, tr("Changer"));
				sel.addEventListener("change", () => { changer.disabled = sel.value === m.role; });
				changer.addEventListener("click", async () => {
					mMembres.effacer();
					changer.disabled = true;
					try {
						const x = await ecrire("PUT", `${base}/membres/${seg(m.compte)}`, { role: sel.value });
						mMembres.dire(tr`${m.nom} : ${LIBELLE_ROLE[x.role]}.${x.invitations_annulees && x.invitations_annulees.length ? tr` ${x.invitations_annulees.length} invitation(s) annulée(s).` : ""}`, "succes");
					} catch (err) { mMembres.dire(err.message, "erreur"); }
					await chargerMembres();
					// Le tableau est redessiné : le focus revient à la liste des rôles de la même ligne.
					const s = corpsMembres.querySelector(`[data-cle="role-${CSS.escape(m.compte)}"]`);
					if (s && !s.disabled) s.focus();
				});
				const retirer = h("button", { type: "button", class: "danger", disabled: moi && p.moi.role !== "admin", on: { click: async () => {
					if (!await confirmer(tr`Retirer ${m.nom} du projet ? Ses jetons de ce projet seront révoqués.`, tr("Retirer"), true)) return;
					try {
						const x = await ecrire("DELETE", `${base}/membres/${seg(m.compte)}`);
						mMembres.dire(tr`${m.nom} retiré${x.jetons_revoques.length ? tr` ; ${x.jetons_revoques.length} jeton(s) révoqué(s)` : ""}.`, "succes");
					} catch (err) { mMembres.dire(err.message, "erreur"); }
					chargerMembres(); chargerJetons();
				} } }, tr("Retirer"));
				// Étape 3.5 (§ 2.4) : lien de reconnexion, montré une fois. Compte admin : pas de bouton (le serveur le refuse
				// toujours ; son lien se crée dans l'administration). Compte qui a un rôle sur un projet que je ne gère pas :
				// refus du serveur (403), affiché tel quel.
				const reconnexion = m.admin ? h("span", { class: "aide", dataset: { role: "reconnexion-admin", compte: m.compte } }, tr("Admin : lien de reconnexion dans l'Administration")) : h("button", { type: "button", disabled: m.desactive, "aria-label": tr`Lien de reconnexion pour ${m.nom}`, dataset: { role: "reconnexion", compte: m.compte }, on: { click: async () => {
					mMembres.effacer(); remplacer(nouvelleReco);
					try {
						const x = await ecrire("POST", `${base}/membres/${seg(m.compte)}/reconnexion`, {});
						remplacer(nouvelleReco, boiteSecret(tr`Lien de reconnexion de ${x.compte.nom}`, x.url, tr`Envoie ce lien à ${x.compte.nom} seulement : il ouvre une session à son nom dans le navigateur qui l'ouvre, une seule fois, jusqu'au ${date(x.expire)}.`, "lien-reconnexion"));
						await chargerMembres();
						nouvelleReco.querySelector("input").focus();
					} catch (err) { mMembres.dire(err.message, "erreur"); }
				} } }, tr("Lien de reconnexion"));
				return h("tr", { dataset: { compte: m.compte } },
					h("td", { "data-label": tr("Nom") }, m.nom, moi ? tr(" (toi)") : "", m.desactive ? tr(" · désactivé") : "", infoTesteur),
					h("td", { "data-label": tr("Rôle") }, h("div", { class: "rangee" }, sel, changer)),
					h("td", { "data-label": tr("Depuis") }, m.depuis ? date(m.depuis) : "—"),
					h("td", { "data-label": tr("Actions"), class: "boutons" }, reconnexion, retirer));
			}));
			remplacer(listeInv, r.invitations.length ? r.invitations.map(i => h("li", { dataset: { id: i.id } },
				tr`${libelleInvitation(i, i.compte_cible_nom)} · créée le ${date(i.cree)}${i.par_nom ? tr(" par ") + i.par_nom : ""} · expire le ${date(i.expire)} `,
				h("button", { type: "button", on: { click: async () => {
					try { await ecrire("DELETE", `${base}/invitations/${seg(i.id)}`); mInv.dire(tr("Invitation annulée."), "succes"); }
					catch (err) { mInv.dire(err.message, "erreur"); }
					chargerMembres();
				} } }, tr("Annuler")))) : h("li", { class: "vide" }, tr("Aucune invitation en attente.")));
			document.body.dataset.charge = "1";
		} catch (err) { mMembres.dire(err.message, "erreur"); }
	}
	async function chargerJetons() {
		try {
			const r = await lire(base + "/jetons");
			remplacer(corpsJetons, r.jetons.length ? r.jetons.map(j => h("tr", { dataset: { id: j.id } },
				h("td", { "data-label": tr("Nom") }, j.nom),
				h("td", { "data-label": tr("Rôle") }, j.role === "mainteneur" ? tr("Mainteneur") : j.role === "publieur" ? tr("Publieur (CI)") : j.role === "clone" ? tr("Clone (lecture du dépôt)") : tr("Agent")),
				h("td", { "data-label": tr("Propriétaire") }, j.pour ? j.pour.nom : tr("aucun")),
				h("td", { "data-label": "Origine", dataset: { role: "origine" } }, j.origine || "—"),
				h("td", { "data-label": tr("Créé") }, date(j.cree)),
				h("td", { "data-label": tr("Expire"), dataset: { role: "expire" } }, j.expire ? (j.expiree ? tr("expiré le ") : tr("le ")) + date(j.expire) : tr("jamais")),
				h("td", { "data-label": tr("État"), dataset: { role: "etat-jeton" } }, j.revoque ? tr("révoqué le ") + date(j.revoque) : j.expiree ? tr("expiré") : h("button", { type: "button", class: "danger", on: { click: async () => {
					if (!await confirmer(tr`Révoquer le jeton « ${j.nom} » ? L'agent qui l'utilise perdra l'accès tout de suite.`, tr("Révoquer"), true)) return;
					try { await ecrire("DELETE", `${base}/jetons/${seg(j.id)}`); mJet.dire(tr("Jeton révoqué."), "succes"); }
					catch (err) { mJet.dire(err.message, "erreur"); }
					chargerJetons();
				} } }, tr("Révoquer"))))) : h("tr", null, h("td", { colspan: "7", class: "vide" }, tr("Aucun jeton."))));
		} catch (err) { mJet.dire(err.message, "erreur"); }
	}
	chargerMembres();
	chargerJetons();
}

// Valeur affichée une fois (lien d'invitation, jeton), avec un bouton « Copier ».
export function boiteSecret(titre, valeur, aide, role) {
	const champVal = h("input", { type: "text", readOnly: true, value: valeur, class: "secret", "aria-label": titre, dataset: { role }, spellcheck: "false" });
	const etat = h("span", { class: "aide", role: "status" });
	return h("div", { class: "boite-secret" },
		h("p", { class: "etiquette" }, titre),
		h("div", { class: "rangee" }, champVal,
			h("button", { type: "button", on: { click: async () => { champVal.select(); etat.textContent = await copier(valeur) ? tr("Copié.") : tr("Sélectionné : copie avec Ctrl+C."); } } }, tr("Copier"))),
		h("p", { class: "aide" }, aide), etat);
}
