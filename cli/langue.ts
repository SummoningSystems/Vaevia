// Langue des messages de la CLI (25/12/2026) : VAEVIA_LANG (fr ou en), sinon celle du système : français s'il l'est,
// anglais sinon. Elle est lue une fois, au lancement ; elle part aussi au serveur (Accept-Language), dont les messages
// d'erreur sont repris tels quels. Le français est écrit dans le code, il sert de clé : tr("lot vide"), tr`lot de ${n}
// octets` (clé « lot de {0} octets »). Un texte absent d'en.ts reste en français (serveur/test/langue.test.ts le refuse).
// Ce qui se lit par programme (--json, clés, statuts, etats) ne change pas de langue. L'aide est en anglais (aide-en.ts).
import fs from "node:fs";
import EN from "./en.ts";

export type Langue = "fr" | "en";
export function langueDe(env: NodeJS.ProcessEnv, windows = process.platform === "win32"): Langue {
	const v = String(env.VAEVIA_LANG || "").toLowerCase();
	if (/^(fr|en)\b/.test(v)) return v.slice(0, 2) as Langue;
	// Sous Windows, LANG vient de Git Bash et ne dit rien du poste : la langue de Windows.
	const l = windows ? "" : [env.LC_ALL, env.LC_MESSAGES, env.LANG].find(x => x && !/^(C|POSIX)\b/.test(x)) || "";
	return /^fr/i.test(l || Intl.DateTimeFormat().resolvedOptions().locale) ? "fr" : "en";
}
export const langue: Langue = langueDe(process.env);

export function tr(texte: string | TemplateStringsArray, ...v: unknown[]): string {
	const cle = typeof texte === "string" ? texte : (texte as readonly string[]).reduce((a, s, i) => a + "{" + (i - 1) + "}" + s);
	const m = langue === "en" && Object.hasOwn(EN, cle) ? EN[cle] : cle;
	return v.length ? m.replace(/\{(\d+)\}/g, (x, i) => Number(i) < v.length ? String(v[Number(i)]) : x) : m;
}
// Document de methode/ dans la langue du poste : METHODE.md en français, METHODE.en.md en anglais (le français s'il manque).
export function documentDe(fichier: string, l: Langue = langue): string {
	const en = fichier.replace(/\.md$/, ".en.md");
	return l === "en" && fs.existsSync(en) ? en : fichier;
}
// Marque du pluriel : « 0 retour » en français, « 0 items » en anglais.
export const pl = (n: number): string => (langue === "en" ? n !== 1 : n > 1) ? "s" : "";
