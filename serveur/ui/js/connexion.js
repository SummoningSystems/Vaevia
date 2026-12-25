// Mot de passe (30/11/2026, serveur/src/mot-de-passe.ts) : formulaire de connexion (écran sans session, page
// d'appairage sans session) et bloc « Mot de passe » de l'Accueil (le choisir, puis le changer).
// Le nom affiché sert d'identifiant. Le serveur limite les essais et ferme les autres sessions à un changement.
import { tr } from "./langue.js";
import { h, remplacer, champ } from "./dom.js";
import { zoneMessage } from "./commun.js";
import { ecrire } from "./api.js";

const MIN = 8;
// HTTP hors de la machine elle-même : le mot de passe passe en clair sur le réseau.
const enClair = () => location.protocol === "http:" && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const avisClair = () => enClair()
	? h("p", { class: "aide", dataset: { role: "avis-http" } }, tr("Connexion non chiffrée (HTTP) : choisis un mot de passe qui ne sert nulle part ailleurs."))
	: null;

// Formulaire « Nom affiché, Mot de passe, Se connecter ». Réussi : la page se recharge, connectée (même adresse).
export function formulaireConnexion() {
	const m = zoneMessage();
	const nom = h("input", { type: "text", name: "username", autocomplete: "username", required: true, maxlength: "60", spellcheck: "false", dataset: { role: "connexion-nom" } });
	const mdp = h("input", { type: "password", name: "password", autocomplete: "current-password", required: true, maxlength: "200", dataset: { role: "connexion-mdp" } });
	const bouton = h("button", { type: "submit", class: "principal" }, tr("Se connecter"));
	const form = h("form", { class: "formulaire compact connexion", dataset: { role: "form-connexion" } },
		champ(tr("Nom affiché"), nom), champ(tr("Mot de passe"), mdp), m,
		h("div", { class: "actions" }, bouton));
	form.addEventListener("submit", async e => {
		e.preventDefault();
		m.effacer();
		bouton.disabled = true;
		try {
			await ecrire("POST", "/api/connexion", { nom: nom.value, mot_de_passe: mdp.value });
			location.reload();
		} catch (err) {
			bouton.disabled = false;
			m.dire(err.statut === 401 ? tr("Nom ou mot de passe incorrect.") : err.message, "erreur");
			mdp.select();
		}
	});
	return form;
}

// Bloc de l'Accueil. Sans mot de passe : un bandeau ouvert qui invite à en choisir un (sinon, un poste réinstallé
// reste sans accès). Avec : repli « Changer mon mot de passe », l'actuel demandé (sauf juste après un lien de
// reconnexion : le serveur l'accepte alors sans).
export function blocMotDePasse(moi) {
	const racine = h("div", { dataset: { role: "mot-de-passe" } });
	function formulaire(avec) {
		const m = zoneMessage();
		// Nom lu par les gestionnaires de mots de passe (autocomplete), pas affiché.
		const identifiant = h("input", { type: "text", autocomplete: "username", value: moi.compte.nom, readOnly: true, hidden: true, tabindex: "-1", "aria-hidden": "true" });
		const actuel = avec ? h("input", { type: "password", autocomplete: "current-password", maxlength: "200", dataset: { role: "mdp-actuel" } }) : null;
		const nouveau = h("input", { type: "password", autocomplete: "new-password", required: true, minlength: String(MIN), maxlength: "200", dataset: { role: "mdp-nouveau" } });
		const encore = h("input", { type: "password", autocomplete: "new-password", required: true, minlength: String(MIN), maxlength: "200", dataset: { role: "mdp-encore" } });
		const bouton = h("button", { type: "submit", class: "principal" }, avec ? tr("Changer le mot de passe") : tr("Enregistrer le mot de passe"));
		const form = h("form", { class: "formulaire compact", dataset: { role: "form-mot-de-passe" } },
			identifiant,
			actuel ? champ(tr("Mot de passe actuel"), actuel, tr("Oublié : demande un lien de reconnexion, ouvre-le, puis change-le ici dans les 15 minutes, sans l'actuel.")) : null,
			h("div", { class: "rangee" }, champ(tr("Nouveau mot de passe"), nouveau, tr`${MIN} caractères ou plus.`), champ(tr("Encore une fois"), encore)),
			avisClair(), m,
			h("div", { class: "actions" }, bouton));
		form.addEventListener("submit", async e => {
			e.preventDefault();
			if (nouveau.value !== encore.value) { m.dire(tr("Les deux mots de passe sont différents."), "erreur"); encore.select(); return; }
			bouton.disabled = true;
			try {
				const corps = { nouveau: nouveau.value };
				if (actuel && actuel.value) corps.actuel = actuel.value;
				const r = await ecrire("PUT", "/api/moi/mot-de-passe", corps);
				moi.compte.mot_de_passe = true;
				dessiner(tr`Mot de passe enregistré. Sur un autre navigateur ou un PC réinstallé : ton nom affiché (${moi.compte.nom}) et ce mot de passe.${r.sessions_fermees ? tr` ${r.sessions_fermees} autre(s) session(s) fermée(s).` : ""}`);
			} catch (err) { bouton.disabled = false; m.dire(err.message, "erreur"); }
		});
		return form;
	}
	function dessiner(succes = "") {
		const ok = zoneMessage();
		if (succes) ok.dire(succes, "succes");
		if (!moi.compte.mot_de_passe) {
			remplacer(racine, h("section", { class: "bandeau", "aria-labelledby": "titre-mdp" },
				h("h2", { id: "titre-mdp" }, tr("Choisis un mot de passe")),
				h("p", null, tr("Avec ton nom affiché ("), h("strong", null, moi.compte.nom), tr(") et un mot de passe, tu te reconnectes seul depuis un autre navigateur ou un PC réinstallé, sans demander de lien.")),
				formulaire(false)));
			return;
		}
		const d = h("details", { class: "sessions", dataset: { role: "changer-mot-de-passe" } },
			h("summary", null, tr("Mon mot de passe")),
			h("p", { class: "aide" }, tr("Pour te connecter : ton nom affiché ("), moi.compte.nom, tr(") et ton mot de passe. Le changer ferme tes autres sessions.")),
			formulaire(true));
		remplacer(racine, ok, d);
	}
	dessiner();
	return racine;
}
