// Noms anglais de la CLI (30/11/2026) : la CLI s'appelle « vaevia » (lanceurs cli/vaevia et cli/vaevia.cmd ; « outil »
// reste), ses commandes et ses options ont un nom anglais. Les noms français restent acceptés, sans être affichés :
// rien de ce qui est déjà branché ne casse (phrases déjà données, METHODE d'avant, scripts).
// Une seule table, lue par l'analyse des arguments (outil.ts), l'aide, et le test qui vérifie la documentation.
// Le code garde les noms internes (français) : nom des commandes, clés des options (opt.serveur…).

// Commande interne → nom anglais (affiché).
export const COMMANDES_EN: Record<string, string> = {
	"connexion": "login",
	"statut": "status",
	"retours liste": "feedback list",
	"retours voir": "feedback show",
	"retours repondre": "feedback reply",
	"capture": "capture",
	"suivi": "progress",
	"export envoyer": "export send",
	"notes envoyer": "notes send",
	"notes liste": "notes list",
	"notes voir": "notes show",
	"importer-artifact": "import-artifact",
	"tickets liste": "tickets list",
	"tickets voir": "tickets show",
	"tickets creer": "tickets create",
	"tickets prendre": "tickets take",
	"tickets rendre": "tickets release",
	"tickets revue": "tickets review",
	"tickets commit": "tickets commit",
	"tickets critere": "tickets criterion",
	"methode": "method",
	"mettre-a-jour": "update",
	"publier": "publish",
	"veille": "watch",
	"apercu": "preview",
	"pages verifier": "pages check",
	"pages sources": "pages sources",
	"pages sceller": "pages seal",
	"brancher": "connect",
	"installer": "install",
	"exporteur": "exporter",
	"executable": "executable",
	"mcp": "mcp",
};

// Option interne → nom anglais (affiché). Les mêmes pour toutes les commandes.
export const OPTIONS_EN: Record<string, string> = {
	"serveur": "server",
	"projet": "project",
	"role": "role",
	"poste": "machine",
	"sans-navigateur": "no-browser",
	"sans-attendre": "no-wait",
	"attendre": "wait",
	"partie": "part",
	"delai": "timeout",
	"agent": "agent",
	"oui": "yes",
	"sans-publier": "no-publish",
	"ancre": "anchor",
	"dossier": "dir",
	"forcer": "force",
	"oublier": "forget",
	"statut": "status",
	"texte": "text",
	"texte-fichier": "text-file",
	"version": "version",
	"lot": "batch",
	"remplacer": "replace",
	"autoriser": "authorize",
	"discipline": "discipline",
	"miens": "mine",
	"titre": "title",
	"retours": "feedback",
	"pages": "pages",
	"critere": "criterion",
	"depot": "repo",
	"fait": "done",
	"pas-fait": "not-done",
	"chemin": "path",
	"si-change": "if-changed",
	"sans-notes": "no-notes",
	"delai-max": "max-wait",
	"une-fois": "once",
	"memoriser": "remember",
	"profil": "profile",
	"tout": "all",
	"json": "json",
};

// Valeurs anglaises acceptées (option interne → valeur anglaise → valeur interne). Les statuts des retours et des
// tickets (nouveau, pris, fait…) sont des données du dépôt de design : ils ne changent pas.
export const VALEURS_EN: Record<string, Record<string, string>> = {
	role: { maintainer: "mainteneur" },
};
// Premier argument d'« exporter » : data | markdown (donnees | markdown).
export const SORTES_EXPORTEUR_EN: Record<string, string> = { data: "donnees" };

const inverse = (t: Record<string, string>) => Object.fromEntries(Object.entries(t).map(([fr, en]) => [en, fr]));
const COMMANDES_FR = inverse(COMMANDES_EN), OPTIONS_FR = inverse(OPTIONS_EN);

// Nom affiché d'une commande interne.
export const nomAnglais = (interne: string): string => COMMANDES_EN[interne] ?? interne;
// Commande interne d'un nom tapé (anglais ou français), ou undefined.
export const commandeInterne = (tape: string, internes: string[]): string | undefined =>
	internes.includes(tape) ? tape : COMMANDES_FR[tape] !== undefined && internes.includes(COMMANDES_FR[tape]) ? COMMANDES_FR[tape] : undefined;
// Option interne d'un nom tapé (anglais ou français).
export const optionInterne = (tape: string): string => OPTIONS_FR[tape] ?? tape;
export const optionAnglaise = (interne: string): string => OPTIONS_EN[interne] ?? interne;
// Valeur interne d'une valeur tapée pour une option.
export const valeurInterne = (option: string, v: string): string => VALEURS_EN[option]?.[v] ?? v;
