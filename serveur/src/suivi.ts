// Suivi par fiche (25/12/2026) : l'état d'avancement que l'équipe pose sur chaque fiche du Wiki, par exemple où en est
// sa reprise dans une nouvelle version développée à côté. Les états sont ceux que déclare le dernier build (data.json,
// clé « suivi », site/SCHEMA.md) ; ce que l'équipe a posé vit dans suivi.json du dépôt de design, un commit par
// changement : { "<sorte>:<ref>": { etat, par, nom, le } }. Une fiche sans état n'y est pas.
// Posé par un humain en session (contributeur, mainteneur, admin) : un agent lit le suivi, il ne le remplit pas.
import { tr } from "./langue.ts";
import fs from "node:fs";
import path from "node:path";
import type { Depot, EntreeSuivi } from "./depot.ts";
import type { Acteur } from "./retours.ts";
import { ErreurApi, invalide, auteurDe } from "./retours.ts";
import { dernierBuild, dossierBuilds } from "./builds.ts";

type Fiche = { kind: string; ref: string; name: string; tab: string; cles: string[] };
export type SuiviDeclare = { titre: string; etats: { id: string; libelle: string }[]; fiches: Fiche[] };
const cleDe = (kind: string, ref: string) => kind + ":" + ref;
export const peutPoserSuivi = (a: Acteur): boolean => !a.agent && ["contributeur", "mainteneur", "admin"].includes(a.role);

// États et fiches suivies du dernier build ; null si le Wiki n'est pas publié ou ne déclare pas de suivi.
export function suiviDeclare(racineProjets: string, projet: string): SuiviDeclare | null {
	const n = dernierBuild(racineProjets, projet);
	if (!n) return null;
	let d: any;
	try { d = JSON.parse(fs.readFileSync(path.join(dossierBuilds(racineProjets, projet), String(n), "data.json"), "utf8")); } catch { return null; }
	if (!d?.suivi || !Array.isArray(d.suivi.etats)) return null;
	const fiches: Fiche[] = [];
	for (const t of Array.isArray(d.tabs) ? d.tabs : []) {
		if (t?.suivi === false) continue;
		for (const s of Array.isArray(t?.sections) ? t.sections : []) for (const it of Array.isArray(s?.items) ? s.items : [])
			if (typeof it?.kind === "string" && (typeof it.id === "string" || typeof it.id === "number"))
				fiches.push({ kind: it.kind, ref: String(it.id), name: String(it.name ?? it.id), tab: String(t.id), cles: [it.id, ...(Array.isArray(it.anciennes_refs) ? it.anciennes_refs : [])].map(r => cleDe(it.kind, String(r))) });
	}
	return { titre: String(d.suivi.titre ?? ""), etats: d.suivi.etats.map((e: string[]) => ({ id: String(e[0]), libelle: String(e[1]) })), fiches };
}

export const instantaneSuivi = (depot: Depot): { entrees: Record<string, EntreeSuivi>; rev: string } => ({ entrees: Object.fromEntries([...depot.suivi].sort(([a], [b]) => a < b ? -1 : 1)), rev: depot.rev });

// Pour la CLI : chaque fiche suivie avec son état ("" : rien de posé), une ancienne ref comprise.
export function fichesSuivies(depot: Depot, s: SuiviDeclare) {
	return s.fiches.map(({ cles, ...f }) => { const e = cles.map(c => depot.suivi.get(c)).find(Boolean); return { ...f, etat: e?.etat ?? "", nom: e?.nom ?? "", le: e?.le ?? "" }; });
}

// { kind, ref, etat ("" : retirer), avant (l'état que montrait la page) }. 409 si quelqu'un l'a changé entre-temps.
export function poserSuivi(depot: Depot, a: Acteur, corps: unknown, declare: () => SuiviDeclare | null, diffuser: () => void): Promise<{ etat: string; rev: string; inchange?: boolean }> {
	if (!peutPoserSuivi(a)) throw new ErreurApi(403, "permission_denied", a.agent ? tr("le suivi est posé par l'équipe dans le Wiki, pas par un agent") : tr("ce rôle ne pose pas le suivi"));
	const c = corps as Record<string, unknown> | null;
	if (!c || typeof c !== "object" || Array.isArray(c)) throw invalide("objet { kind, ref, etat, avant } attendu");
	for (const k of ["kind", "ref", "etat", "avant"]) if (typeof c[k] !== "string" || (c[k] as string).length > 1000) throw invalide(tr`${k} : texte attendu`);
	return depot.file.executer(async () => {
		const s = declare();
		if (!s) throw invalide(tr("ce Wiki ne déclare pas de suivi (data.json, clé « suivi »)"));
		const cle = cleDe(c.kind as string, c.ref as string);
		const f = s.fiches.find(x => x.cles[0] === cle) || s.fiches.find(x => x.cles.includes(cle));
		if (!f) throw new ErreurApi(404, "not_found", tr("fiche absente du Wiki publié, ou d'un onglet sans suivi : recharger la page"));
		const etat = s.etats.find(e => e.id === c.etat);
		if (c.etat !== "" && !etat) throw invalide(tr`état inconnu : ${String(c.etat).slice(0, 40)} (${s.etats.map(e => e.id).join(", ")})`);
		const actuel = f.cles.map(k => depot.suivi.get(k)).find(Boolean);
		if ((actuel?.etat ?? "") === c.etat) return { etat: c.etat as string, rev: depot.rev, inchange: true };
		if ((actuel?.etat ?? "") !== c.avant) throw new ErreurApi(409, "conflict", tr`état changé entre-temps par ${actuel?.nom || tr("quelqu'un d'autre")}`);
		const apres = new Map(depot.suivi);
		for (const k of f.cles) apres.delete(k);
		if (etat) apres.set(f.cles[0], { etat: etat.id, par: a.id, nom: a.nom, le: new Date().toISOString() });
		const rev = await depot.appliquerTout({ suivi: apres }, auteurDe(a), `suivi : ${f.name} (${f.cles[0]}) : ${etat ? etat.libelle : "aucun état"}`);
		diffuser();
		return { etat: c.etat as string, rev };
	});
}
