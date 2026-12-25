// CLI « vaevia » : pose un exporteur de départ (étape 3.9, G6 ; docs/etape3-9-sections-1-a-6.md, lot 4).
//   vaevia exporter <data|markdown|code> [--force]
// Le code est recopié depuis methode/exporteurs.md (« Kit de départ » et section Markdown) : un seul endroit à tenir,
// déjà vérifié par les tests. Écrit tools/site-retours/<fichier> dans le dépôt de .outil.json ; déclare
// publier.exporteur dans .outil.json s'il ne l'est pas encore. Ne remplace un fichier existant qu'avec --force.
// Aucune opération Git : le résumé dit quoi commiter.
import { tr } from "./langue.ts";
import fs from "node:fs";
import path from "node:path";
import { CODES, usage, erreur, chargerConfig, emettre, RACINE_OUTIL } from "./commun.ts";
import type { Commande } from "./commun.ts";
import { SORTES_EXPORTEUR_EN } from "./anglais.ts";

export const KITS: Record<string, { fichier: string; marque: string }> = {
	donnees: { fichier: "export.mjs", marque: tr("`tools/site-retours/export.mjs` (kit « donnees »)") },
	markdown: { fichier: "export-md.mjs", marque: "`tools/site-retours/export-md.mjs`" },
	// Code existant C++ / Qt (07/12/2026) : la recette entière, telle que vérifiée, plutôt qu'une copie à la main.
	code: { fichier: "export-code.mjs", marque: "`tools/site-retours/export-code.mjs`" },
};
// Le bloc ```js qui suit la ligne de marque, dans exporteurs.md.
export function codeDuKit(nom: string, doc = fs.readFileSync(path.join(RACINE_OUTIL, "methode", "exporteurs.md"), "utf8")): string {
	const k = KITS[nom];
	const i = doc.split(/\r?\n/).findIndex(l => l.startsWith(k.marque));
	if (i < 0) throw erreur(tr`kit « ${nom} » introuvable dans methode/exporteurs.md`);
	const reste = doc.split(/\r?\n/).slice(i + 1);
	if (reste[0] !== "```js") throw erreur(tr`kit « ${nom} » : bloc de code attendu après sa ligne dans methode/exporteurs.md`);
	const fin = reste.indexOf("```", 1);
	return reste.slice(1, fin).join("\n") + "\n";
}

export const COMMANDES_EXPORTEUR: Commande[] = [{
	nom: "exporteur", usage: "vaevia exporter <data|markdown|code> [--force] [--json]",
	resume: "pose un exporteur de départ dans tools/site-retours/ (fichiers JSON ou CSV du projet, documents Markdown, ou carte d'un code existant C++ / Qt) et le déclare dans .outil.json",
	detail: "donnees : export.mjs, qui lit des fichiers JSON ou CSV décrits dans SOURCES (à remplir). markdown : export-md.mjs, pour des documents de design (DOCS, SORTES, ORDRE). " +
		"code : export-code.mjs, la carte d'un logiciel existant C++ / Qt (écrans, fonctions, classes, tests cas par cas, configuration, dépendances, architecture ; METHODE § 4, « Code existant ») ; réglages en tête (TITRE, NOUVELLE_VERSION, VALEURS, COMMENTAIRES…). " +
		"Recopié depuis methode/exporteurs.md (« Kit de départ ») ; un fichier déjà là n'est remplacé qu'avec --force. publier.exporteur de .outil.json est posé s'il manque, jamais changé. Aucune opération Git. " +
		"Un exporteur générique ne lit que des fichiers : une valeur calculée par le projet demande un exporteur propre (METHODE § 4, étape 3).",
	exemple: "vaevia exporter data\n  vaevia exporter markdown\n  vaevia exporter code",
	options: { forcer: "drapeau" }, positionnels: [1, 1], refuseeSousVeille: () => true,
	faire: async (ctx, pos, opt) => {
		const nom = SORTES_EXPORTEUR_EN[String(pos[0])] ?? String(pos[0]);   // « data » : donnees (anglais.ts)
		if (!KITS[nom]) throw usage(tr`kit inconnu : « ${nom} » (data, markdown ou code)`);
		const cfg = chargerConfig(ctx);
		const racine = path.dirname(cfg.chemin);
		const rel = path.posix.join("tools", "site-retours", KITS[nom].fichier);
		const f = path.join(racine, rel);
		const existe = fs.existsSync(f);
		if (existe && !opt.forcer) throw erreur(tr`${rel} existe déjà : rien n'est remplacé (--force pour l'écraser)`, { code: "existe" });
		fs.mkdirSync(path.dirname(f), { recursive: true });
		fs.writeFileSync(f, codeDuKit(nom));
		// .outil.json : publier.exporteur posé s'il manque (les autres clés gardées telles quelles).
		const brut = JSON.parse(fs.readFileSync(cfg.chemin, "utf8").replace(/^﻿/, ""));
		const declare = !brut.publier || !Array.isArray(brut.publier.exporteur) || !brut.publier.exporteur.length;
		if (declare) {
			brut.publier = { ...(brut.publier || {}), exporteur: ["node", rel, "--out={data}"] };
			fs.writeFileSync(cfg.chemin, JSON.stringify(brut, null, 2) + "\n");
		}
		// Un autre exporteur déjà déclaré (07/12/2026) : il reste, mais la commande dit quoi mettre pour publier avec ce kit.
		const actuel = declare ? null : brut.publier.exporteur, propose = ["node", rel, "--out={data}"];
		const autre = actuel && !actuel.some((a: unknown) => typeof a === "string" && a.replace(/\\/g, "/").includes(rel));
		const reglages = nom === "donnees" ? tr("SOURCES (un onglet par fichier JSON ou CSV)") : nom === "code" ? tr("TITRE, NOUVELLE_VERSION (s'il y a une nouvelle version à côté), EST_TEST et IGNORER si le dépôt range autrement ses tests ou son code tiers") : tr("DOCS, SORTES et ORDRE");
		emettre(ctx, { kit: nom, fichier: rel, remplace: existe, declare, ...(autre ? { exporteur_actuel: actuel, exporteur_propose: propose } : {}), a_commiter: [rel, ...(declare ? [path.basename(cfg.chemin)] : [])] }, [
			`${existe ? tr("remplacé") : tr("posé")} : ${rel}`,
			declare ? `.outil.json : publier.exporteur = ["node", "${rel}", "--out={data}"]`
				: autre ? tr`.outil.json : publier.exporteur déclare un autre exporteur (${JSON.stringify(actuel)}), inchangé : pour publier avec ce kit, le remplacer par ${JSON.stringify(propose)}, après avoir repris dans ${rel} ses réglages et ses captures (avec l'accord de l'humain)`
				: tr(".outil.json : publier.exporteur déjà déclaré, inchangé"),
			tr`à faire : remplir ${reglages} en tête du fichier, choisir les champs utiles (METHODE § 4), puis vaevia publish`,
			tr`à commiter : ${rel}${declare ? ", .outil.json" : ""} (aucune opération Git n'a été faite)`,
		]);
		return CODES.ok;
	},
}];
