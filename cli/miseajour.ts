// CLI « vaevia » : mise à jour de la CLI par le serveur (01/12/2026).
//   vaevia update [--server URL]   remplace la CLI de ce poste (méthode et recettes comprises) par celle du serveur
// La CLI installée par la ligne du serveur porte EMPREINTE (contenu) et SERVEUR (origine) ; chaque réponse du serveur
// porte l'empreinte de la CLI qu'il distribue (X-Vaevia-Cli) : quand elles diffèrent, la CLI le dit une fois et propose
// « vaevia update » (commun.ts, noterVersionsServeur). « vaevia method » et « vaevia exporter » ne parlent pas au
// serveur : elles le sondent d'abord (sonderMiseAJour, 3 s au plus, silencieuse hors ligne), parce que ce sont elles
// qui servent la méthode et les recettes, ce qu'une CLI ancienne a de plus trompeur.
// La mise à jour elle-même : l'installeur du serveur (<serveur>/vaevia/installer.mjs), lancé par Node sur le dossier
// de cette CLI (VAEVIA_OUTIL_DOSSIER). Refusée depuis un dépôt de l'outil (git pull), dans un dossier que l'installeur
// n'a pas écrit (pas d'EMPREINTE : rien n'est supprimé), et sous la veille (changer le programme est un choix humain).
import { tr } from "./langue.ts";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
	CODES, ErreurCli, erreur, usage, emettre, chargerConfig, normaliserServeur, noterVersionsServeur, messageMiseAJour,
	RACINE_OUTIL, VERSION_CLI, EMPREINTE_CLI, ENTETE_CLI, SERVEUR_INSTALLATION, DEPOT_OUTIL,
} from "./commun.ts";
import type { Commande, Contexte, Options } from "./commun.ts";

// Le serveur à interroger : --server, sinon .outil.json (dossier courant ou parents), sinon celui de l'installation.
function serveurDe(ctx: Contexte, opt: Options = {}): { serveur: string; source: "option" | "configuration" | "installation" } | null {
	if (typeof opt.serveur === "string" && opt.serveur) return { serveur: normaliserServeur(opt.serveur), source: "option" };
	try { return { serveur: chargerConfig(ctx).serveur, source: "configuration" }; } catch { }
	try { if (SERVEUR_INSTALLATION) return { serveur: normaliserServeur(SERVEUR_INSTALLATION), source: "installation" }; } catch { }
	return null;
}

// Sonde, pour les commandes qui ne parlent pas au serveur. Ne lève jamais ; prévient sur stderr (stdout reste propre).
export async function sonderMiseAJour(ctx: Contexte): Promise<void> {
	if (ctx.env.VAEVIA_SANS_SONDE === "1") return;
	const s = serveurDe(ctx);
	if (!s) return;
	try {
		const r = await fetch(s.serveur + "/vaevia", { method: "HEAD", headers: { "X-Vaevia-Cli": ENTETE_CLI }, redirect: "error", signal: AbortSignal.timeout(3000) });
		noterVersionsServeur(ctx, s.serveur, r.headers.get("x-wdd-version"), r.headers.get("x-vaevia-cli"));
	} catch { }
}

const lire = (f: string) => { try { return fs.readFileSync(path.join(RACINE_OUTIL, f), "utf8").trim().slice(0, 40); } catch { return ""; } };
const dedans = (p: string, racine: string) => { const r = path.relative(racine, p); return r === "" || (!r.startsWith("..") && !path.isAbsolute(r)); };

export const COMMANDES_MISE_A_JOUR: Commande[] = [{
	nom: "mettre-a-jour", usage: "vaevia update [--server URL] [--json]",
	resume: "remplace la CLI de ce poste, méthode et recettes comprises, par celle que distribue le serveur ; relire ensuite vaevia method",
	detail: "Serveur : --server, sinon celui de .outil.json, sinon celui qui a installé la CLI. Lance l'installeur du serveur (<serveur>/vaevia/installer.mjs) sur le dossier de cette CLI : " +
		"le jeton, .outil.json et les fichiers du dépôt ne changent pas. Une commande prévient d'elle-même quand le serveur distribue une autre CLI (« mise à jour disponible ») ; vaevia status le dit aussi. " +
		"Refusée pour une CLI lancée depuis un dépôt de l'outil (git pull), et pendant un traitement lancé par la veille.",
	exemple: "vaevia update",
	options: { serveur: "valeur" }, positionnels: [0, 0],
	refuseeSousVeille: () => true,
	raisonSousVeille: tr("changer la CLI du poste est un choix de l'humain : le signaler dans le compte rendu (METHODE § 3, « Mise à jour de la CLI »)."),
	faire: async (ctx, _pos, opt) => {
		if (DEPOT_OUTIL) throw erreur(tr`cette CLI tourne depuis un dépôt de l'outil (${RACINE_OUTIL}) : la mettre à jour comme il a été installé (dépôt cloné : git pull ; paquet hors ligne : le paquet suivant), pas avec vaevia update`);
		if (!EMPREINTE_CLI || !fs.existsSync(path.join(RACINE_OUTIL, "cli", "outil.ts")))
			throw erreur(tr`${RACINE_OUTIL} n'a pas été installé par la ligne d'un serveur (fichier EMPREINTE absent) : rien n'est remplacé. Relancer la ligne que donne <serveur>/vaevia`);
		if (dedans(path.resolve(ctx.cwd), RACINE_OUTIL)) throw erreur(tr`lancer vaevia update hors du dossier de la CLI (${RACINE_OUTIL}) : il est remplacé`);
		const s = serveurDe(ctx, opt);
		if (!s) throw usage(tr("serveur inconnu : vaevia update --server <URL> (l'adresse du serveur, celle du navigateur)"));
		let script: string;
		try {
			const r = await fetch(s.serveur + "/vaevia/installer.mjs", { redirect: "error", signal: AbortSignal.timeout(60000) });
			if (!r.ok) throw erreur(tr`le serveur ${s.serveur} n'a pas donné l'installeur (${r.status}) : relancer à la main la ligne que donne ${s.serveur}/vaevia`);
			script = await r.text();
		} catch (e) {
			if (e instanceof ErreurCli) throw e;
			const c = (e as Error)?.cause as Error | undefined;
			throw erreur(tr`serveur injoignable (${s.serveur}) : ${c?.message || (e as Error)?.message || e}`);
		}
		const avant = { version: VERSION_CLI, empreinte: EMPREINTE_CLI };
		// L'installeur lu sur l'entrée standard (module) ; il remplace ce dossier, puis réécrit SERVEUR et les lanceurs.
		const x = spawnSync(process.execPath, ["--input-type=module"], { input: script, encoding: "utf8", windowsHide: true, cwd: ctx.cwd, timeout: 300000,
			env: { ...ctx.env, VAEVIA_OUTIL_DOSSIER: RACINE_OUTIL } });
		const journal = [x.stdout || "", x.stderr || ""].join("\n").split(/\r?\n/).map(l => l.trimEnd()).filter(l => l && !/^In this terminal/.test(l));
		if (x.status !== 0) {
			for (const l of journal) ctx.stderr(l);
			throw erreur(tr`mise à jour échouée (${x.error ? x.error.message : "code " + x.status}) : relancer à la main la ligne que donne ${s.serveur}/vaevia`, { journal });
		}
		const apres = { version: lire("VERSION") || "inconnue", empreinte: lire("EMPREINTE") };
		const change = apres.empreinte !== avant.empreinte;
		emettre(ctx, { serveur: s.serveur, source: s.source, dossier: RACINE_OUTIL, avant, apres, change, journal }, [
			...journal,
			change ? tr`CLI mise à jour depuis ${s.serveur} : version ${avant.version} → ${apres.version} (${RACINE_OUTIL})` : tr`CLI déjà à jour (version ${apres.version}, ${s.serveur}) : réinstallée telle quelle`,
			...(change ? [tr("La méthode a pu changer : la relire (vaevia method) avant de continuer. Le Wiki, lui, n'a pas changé : le comparer au § 4 et proposer à l'humain de refaire le cadrage s'il y manque des onglets (METHODE § 3, « Mise à jour de la CLI »).")] : []),
		]);
		return CODES.ok;
	},
}];

// Pour vaevia status : la phrase de l'état connu (après au moins un appel au serveur).
export const phraseMiseAJour = (etat: string, serveur: string): string =>
	etat === "a-jour" ? tr("à jour") : etat === "inconnu" ? tr("état inconnu (serveur ancien ?)") : (messageMiseAJour(etat as any, serveur) || "");
