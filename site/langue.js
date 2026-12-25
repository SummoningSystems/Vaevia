// Langue des messages de build.js, de valider-notes.js et de schema-svg.js (25/12/2026). Le français est écrit dans le
// code et sert de clé, comme dans la CLI (cli/langue.ts) et le serveur (serveur/src/langue.ts) : tr("texte"), tr`onglet
// ${id}` (clé « onglet {0} »), anglais dans en.js. build.js, lancé seul ou par le serveur, lit VAEVIA_LANG (fr par
// défaut) ; la CLI et le serveur, qui chargent les règles des notes dans leur processus, donnent leur langue : regler().
// CommonJS sans dépendance.
"use strict";
const EN = require("./en.js");

let langue = () => /^en\b/i.test(process.env.VAEVIA_LANG || "") ? "en" : "fr";
function tr(texte, ...v) {
	const cle = typeof texte === "string" ? texte : texte.reduce((a, s, i) => a + "{" + (i - 1) + "}" + s);
	const m = langue() === "en" && Object.hasOwn(EN, cle) ? EN[cle] : cle;
	return v.length ? m.replace(/\{(\d+)\}/g, (x, i) => Number(i) < v.length ? String(v[Number(i)]) : x) : m;
}
module.exports = { tr, regler: f => { langue = f; } };
