// Langue des réponses du serveur (25/12/2026) : messages d'erreur, pages HTML, bandeau du Wiki, notifications.
// Celle de la requête en cours (AsyncLocalStorage, posée par le routeur) : cookie vaevia_langue (choisi dans l'interface),
// sinon Accept-Language, sinon WDD_LANGUE (fr ou en, « fr » par défaut). Hors d'une requête : WDD_LANGUE.
// Le français est écrit dans le code, il sert de clé : tr("introuvable"), tr`ticket tenu par ${nom}` (clé « ticket tenu
// par {0} »). Un texte absent d'en.ts reste en français. Le journal du serveur (sortie du programme), le journal d'audit
// et les commits du dépôt de design restent en français : ce sont des données, écrites une fois pour tous.
import { AsyncLocalStorage } from "node:async_hooks";
import type { IncomingMessage } from "node:http";
import EN from "./en.ts";

export type Langue = "fr" | "en";
export const COOKIE_LANGUE = "vaevia_langue";
const contexte = new AsyncLocalStorage<Langue>();
let defaut: Langue = "fr";
export const estLangue = (l: unknown): l is Langue => l === "fr" || l === "en";
export function reglerLangue(l: Langue): void { defaut = l; }
export const langue = (): Langue => contexte.getStore() ?? defaut;
export const enLangue = <T>(l: Langue, f: () => T): T => contexte.run(l, f);
// Hors de la requête qui l'a déclenché (notification envoyée à toute l'équipe) : la langue du serveur.
export const enLangueDuServeur = <T>(f: () => T): T => contexte.run(defaut, f);

export function langueDe(req: IncomingMessage): Langue {
	const c = /(?:^|;\s*)vaevia_langue=(fr|en)\s*(?:;|$)/.exec(String(req.headers.cookie || ""));
	if (c) return c[1] as Langue;
	const l = String(req.headers["accept-language"] || "").split(",").map(x => {
		const [nom, ...p] = x.trim().split(";"); const q = p.map(y => /^\s*q=([\d.]+)/.exec(y)).find(Boolean);
		return { nom: nom.toLowerCase().split("-")[0], q: q ? Number(q[1]) : 1 };
	}).filter(x => /^[a-z]{2,3}$/.test(x.nom) && x.q > 0).sort((a, b) => b.q - a.q);
	const connue = l.find(x => estLangue(x.nom));
	// Un navigateur dans une autre langue : l'anglais. Rien de demandé (ou « * », ce qu'envoie Node) : celle du serveur.
	return connue ? connue.nom as Langue : l.length ? "en" : defaut;
}

export function tr(texte: string | TemplateStringsArray, ...v: unknown[]): string {
	const cle = typeof texte === "string" ? texte : (texte as readonly string[]).reduce((a, s, i) => a + "{" + (i - 1) + "}" + s);
	const m = langue() === "en" && Object.hasOwn(EN, cle) ? EN[cle] : cle;
	return v.length ? m.replace(/\{(\d+)\}/g, (x, i) => Number(i) < v.length ? String(v[Number(i)]) : x) : m;
}
// Marque du pluriel : « 0 retour » en français, « 0 items » en anglais.
export const pl = (n: number): string => (langue() === "en" ? n !== 1 : n > 1) ? "s" : "";
