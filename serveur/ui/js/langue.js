// Langue de l'interface (25/12/2026) : français ou anglais. Celle choisie (cookie vaevia_langue, lu aussi par le serveur :
// serveur/src/langue.ts), sinon la première des langues du navigateur que l'on sait, sinon l'anglais.
// Le français est écrit dans le code, il sert de clé : tr("Fermer"), tr`Fermer ${t.id}` (clé « Fermer {0} »). Un texte
// absent d'en.js reste en français (le test serveur/ui/tests/langue.test.ts refuse qu'il en manque).
import EN from "./en.js";

const NOM = "vaevia_langue";
function choisie() {
	const c = document.cookie.match(/(?:^|; )vaevia_langue=(fr|en)(?:;|$)/);
	if (c) return c[1];
	for (const l of navigator.languages || [navigator.language || ""]) { const m = /^(fr|en)\b/i.exec(l); if (m) return m[1].toLowerCase(); }
	return "en";
}
export const langue = choisie();
export const locale = langue === "fr" ? "fr-FR" : (navigator.languages || []).find(l => /^en-/i.test(l)) || "en-GB";
export function changerLangue(l) {
	document.cookie = `${NOM}=${l}; Path=/; Max-Age=31536000; SameSite=Lax`;
	location.reload();
}

export function tr(texte, ...v) {
	const cle = Array.isArray(texte) ? texte.reduce((a, s, i) => a + "{" + (i - 1) + "}" + s) : texte;
	const m = langue === "en" && Object.hasOwn(EN, cle) ? EN[cle] : cle;
	return v.length ? m.replace(/\{(\d+)\}/g, (x, i) => i < v.length ? String(v[i]) : x) : m;
}
// Marque du pluriel : « 0 retour » en français, « 0 items » en anglais.
export const pl = n => (langue === "en" ? n !== 1 : n > 1) ? "s" : "";
