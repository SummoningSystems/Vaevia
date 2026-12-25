// Mot de passe d'un compte (30/11/2026) : se reconnecter depuis un autre navigateur ou un poste réinstallé sans
// demander de lien. Facultatif : l'invitation et le lien de reconnexion restent ; le lien sert aussi de « mot de passe
// oublié » (une session qui vient d'en être ouverte peut choisir un nouveau mot de passe sans l'ancien).
// - Identifiant : le nom affiché, sans tenir compte de la casse ni des espaces en trop (normaliserNom). Deux comptes
//   qui ont le même nom ne peuvent pas avoir de mot de passe tous les deux : vérifié en posant un mot de passe, en
//   renommant un compte (administration) et à l'acceptation d'une invitation avec mot de passe.
// - Empreinte scrypt salée (node:crypto, asynchrone : le serveur n'a qu'un processus, flux SSE compris), jamais le
//   SHA-256 des autres secrets (aléatoires, eux) : un mot de passe choisi se devine, il faut un calcul coûteux.
// - Essais limités (Freins) : par nom, 5 échecs en 15 min, puis une attente qui double à chaque échec (5 s, 10 s…,
//   5 min au plus) ; par adresse IP, 30 échecs en 15 min. Une attente plutôt qu'un blocage : un collègue qui tape
//   exprès un mauvais mot de passe ne bloque pas un compte pour longtemps. L'essai est compté avant le calcul de
//   l'empreinte (des essais envoyés en même temps ne passent pas tous), puis décompté s'il réussit.
import { tr } from "./langue.ts";
import crypto from "node:crypto";
import { ErreurApi } from "./retours.ts";

export const MIN_MOT_DE_PASSE = 8;
export const MAX_MOT_DE_PASSE = 200;
// Une session ouverte depuis moins de 15 min (invitation, lien de reconnexion, connexion) peut changer le mot de passe
// sans donner l'ancien : c'est le chemin du mot de passe oublié.
export const FRAICHEUR_SESSION_MS = 15 * 60 * 1000;

const N = 16384, R = 8, P = 1, LONGUEUR = 32;
const scrypt = (mdp: string, sel: Buffer, n: number, r: number, p: number): Promise<Buffer> => new Promise((ok, ko) =>
	crypto.scrypt(mdp.normalize("NFC"), sel, LONGUEUR, { N: n, r, p, maxmem: 64 * 1024 * 1024 }, (e, cle) => e ? ko(e) : ok(cle)));

export function validerMotDePasse(v: unknown): string {
	if (typeof v !== "string" || [...v].length < MIN_MOT_DE_PASSE || v.length > MAX_MOT_DE_PASSE || !v.trim())
		throw new ErreurApi(400, "invalid_document", tr`mot de passe : ${MIN_MOT_DE_PASSE} à ${MAX_MOT_DE_PASSE} caractères`);
	return v;
}

// « scrypt$N$r$p$sel$empreinte » (base64url).
export async function empreinteMotDePasse(mdp: string): Promise<string> {
	const sel = crypto.randomBytes(16);
	const cle = await scrypt(mdp, sel, N, R, P);
	return `scrypt$${N}$${R}$${P}$${sel.toString("base64url")}$${cle.toString("base64url")}`;
}

// Vrai si le mot de passe correspond. Une empreinte illisible ne correspond à rien.
export async function verifierMotDePasse(mdp: string, empreinte: string): Promise<boolean> {
	const m = /^scrypt\$(\d+)\$(\d+)\$(\d+)\$([A-Za-z0-9_-]+)\$([A-Za-z0-9_-]+)$/.exec(empreinte);
	if (!m || mdp.length > MAX_MOT_DE_PASSE) return false;
	const [n, r, p] = [Number(m[1]), Number(m[2]), Number(m[3])];
	if (n > 1 << 20 || r > 32 || p > 16) return false;
	const attendu = Buffer.from(m[5], "base64url");
	let cle: Buffer;
	try { cle = await scrypt(mdp, Buffer.from(m[4], "base64url"), n, r, p); } catch { return false; }
	return cle.length === attendu.length && crypto.timingSafeEqual(cle, attendu);
}

// Empreinte d'un mot de passe que personne n'a : un nom inconnu coûte le même calcul qu'un mauvais mot de passe.
let factice: Promise<string> | null = null;
export const empreinteFactice = (): Promise<string> => factice ??= empreinteMotDePasse(crypto.randomBytes(24).toString("base64url"));

// Nom comparé : espaces réduits, casse ignorée, forme NFC.
export const normaliserNom = (s: string): string => s.normalize("NFC").replace(/\s+/g, " ").trim().toLocaleLowerCase("fr");

const FENETRE_MS = 15 * 60 * 1000;
const ECHECS_LIBRES = 5, ATTENTE_BASE_MS = 5000, ATTENTE_MAX_MS = 5 * 60 * 1000;
const MAX_IP = 30, MAX_CLES = 10000;

// Limite des essais (mémoire du processus : un redémarrage la remet à zéro).
export class Freins {
	private noms = new Map<string, number[]>();
	private ips = new Map<string, number[]>();
	private purger(m: Map<string, number[]>, cle: string, now: number): number[] {
		const l = (m.get(cle) || []).filter(t => t > now - FENETRE_MS);
		if (l.length) m.set(cle, l); else m.delete(cle);
		return l;
	}
	// Millisecondes à attendre avant le prochain essai (0 : permis).
	attente(nom: string, ip: string, now = Date.now()): number {
		const n = this.purger(this.noms, nom, now), i = this.purger(this.ips, ip, now);
		let ms = 0;
		if (n.length >= ECHECS_LIBRES) ms = Math.max(ms, n[n.length - 1] + Math.min(ATTENTE_BASE_MS * 2 ** (n.length - ECHECS_LIBRES), ATTENTE_MAX_MS) - now);
		if (i.length >= MAX_IP) ms = Math.max(ms, i[0] + FENETRE_MS - now);
		return Math.max(0, ms);
	}
	// Compte un essai (échec présumé) ; rend son instant, pour le décompter s'il réussit.
	echec(nom: string, ip: string, now = Date.now()): number {
		for (const [m, cle] of [[this.noms, nom], [this.ips, ip]] as const) {
			const l = this.purger(m, cle, now);
			l.push(now); m.set(cle, l);
			// Bornée : au-delà, les plus anciennes clés partent (ordre d'insertion de la Map).
			while (m.size > MAX_CLES) m.delete(m.keys().next().value as string);
		}
		return now;
	}
	// Essai réussi : les échecs du nom sont oubliés, et cet essai ne compte pas pour l'adresse.
	reussite(nom: string, ip = "", instant?: number): void {
		this.noms.delete(nom);
		const l = this.ips.get(ip);
		if (l && instant !== undefined) { const i = l.indexOf(instant); if (i >= 0) l.splice(i, 1); if (!l.length) this.ips.delete(ip); }
	}
}

export const tropDEssais = (ms: number): ErreurApi =>
	new ErreurApi(429, "quota_exceeded", tr`trop d'essais : réessaie dans ${Math.ceil(ms / 1000)} s`, { attente: Math.ceil(ms / 1000) });
