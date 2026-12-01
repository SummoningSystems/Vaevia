# Exporteurs

Complément de `METHODE.md` (§ 4 et § 5). Le schéma complet de `data.json` est dans `site/SCHEMA.md` du dépôt de l'outil ; `site/build.js`, lancé par le serveur à chaque `vaevia export send`, en est le juge.

L'exporteur est le seul code propre au projet. Il vit **dans le dépôt du code**, par convention dans `tools/site-retours/` (un seul dossier pour tout le projet, tirets compris, même sous Godot : `res://tools/site-retours/` est valide). Il est commité. Il écrit `data.json` **hors du dépôt**, dans le dossier de travail de l'agent (chemin passé en argument), puis :

```
vaevia export send <dossier de travail>/data.json
```

Le serveur lit les notes datées de son dépôt de design, construit le Wiki et répond par le numéro de build, le poids et l'URL. Une erreur de construction revient avec le message de `build.js` (code de sortie 1) : la corriger **dans l'exporteur**, jamais en retouchant `data.json` à la main.

## Principes

- **Lire ce que le projet utilise vraiment** : les ressources chargées par le jeu, la configuration lue par l'application, les fonctions qui calculent les valeurs affichées. Si l'écran montre « 12 dégâts » ou « seuil d'alarme 45 °C » via une formule, l'exporteur appelle la même formule, il ne la recopie pas.
- **Jamais de valeur en dur** dans l'exporteur : une constante de démonstration devient vite fausse. Seuls les libellés de présentation (noms d'onglets, de champs) sont écrits à la main.
- **Refs stables** : l'id de chaque élément vient du projet (nom de fichier, clé, route, GUID, identifiant d'exigence), jamais d'un compteur ni d'un ordre d'affichage. Un renommage inévitable se déclare dans `anciennes_refs` de l'élément (liste des anciens id, même sorte) : ses retours restent sur la fiche et le Wiki montre « Ref avant → après » dans l'onglet Changements. Une table de correspondance tenue dans l'exporteur suffit (`{"gobelin": ["goblin"]}`), à garder tant que des retours ouverts portent l'ancienne ref.
- **Sûr** : refuser de tourner sans `--out`, refuser une sortie dans le dépôt ou dans les données de l'utilisateur, ne charger ni écrire aucune sauvegarde ou base réelle, ne rien exporter de secret (clés, jetons, mots de passe, e-mails, adresses internes, données de joueurs, d'utilisateurs ou de clients). Lister explicitement les champs exportés (liste blanche) plutôt que tout sérialiser : un objet sérialisé tel quel est de toute façon refusé par le build.
- **Valeurs** : texte, nombre, booléen ou liste de ceux-ci. Les nombres sont affichés au format du Wiki (`2.5` → « 2,5 » en français) ; une valeur à montrer telle quelle (version, code, année avec séparateur) s'écrit en texte. `null`, `NaN`, un objet : refusés.
- **Images** : si les éléments en ont une, la fiche la montre, en URI `data:` (64 à 128 px), lue dans le fichier source : section « Images » ci-dessous. Une URL `http(s)` est refusée. Le Wiki entier ne dépasse pas 16 Mio.
- **Liens internes** : écrire l'id brut du projet (`#regles--reminder.monthly`) ; le build le réduit en ancre et vérifie qu'elle existe.
- **Types de retour** adaptés au domaine dans `ui.fb.cats` (« Trop fort / Trop faible » sont des types de jeu). Pour une application : `[["bug","Bug"],["ergonomie","Ergonomie"],["texte","Texte"],["idee","Idée"],["autre","Autre"]]`.
- **Rapide et sans fenêtre** : quelques secondes ; affiche un résumé (`N onglets, M éléments -> chemin`) et sort avec un code non nul en cas d'erreur.
- `generated` = date ISO de l'export, prise sur l'horloge du système ; ajouter si possible le commit courant dans `subtitle` (« hors git » sinon, sans planter).

Pour une pile absente ci-dessous (C++, Rust, Java, base de données, fichiers d'exigences) : même forme. Un petit programme dans `tools/site-retours/`, lancé depuis la racine du dépôt, qui lit ce que le logiciel lit (ou appelle ses propres modules) et écrit le JSON. Si le langage du projet ne sait pas écrire le JSON facilement, faire écrire au projet un fichier intermédiaire (CSV, configuration) et le convertir en Node ou en Python, sans recopier de valeur.

## Kit de départ (`vaevia exporter`)

Deux exporteurs prêts à poser, le temps d'en écrire un propre au projet :

```
vaevia exporter data     # fichiers JSON ou CSV du projet
vaevia exporter markdown    # documents de design en Markdown (section Markdown, plus bas)
```

- **Ce que fait la commande** : elle écrit l'exporteur dans `tools/site-retours/` (`export.mjs`, ou `export-md.mjs`), recopié depuis ce document. Si `.outil.json` n'a pas encore de `publier.exporteur`, elle le déclare. Un fichier déjà là n'est jamais remplacé sans `--force`.
- **Ce qu'il reste à faire** : remplir les réglages en tête du fichier (`SOURCES`, ou `DOCS`, `SORTES`, `ORDRE`), choisir les champs utiles à la décision, puis publier (`vaevia publish`).
- **Limite** : un exporteur générique lit des fichiers. Une valeur calculée par le jeu ou l'application (dégâts réels, seuil appliqué) demande un exporteur qui appelle les fonctions du projet (sections par moteur et par langage, plus bas). YAML : le convertir avec l'outil du projet, ou écrire l'exporteur dans la pile du projet, qui sait déjà le lire.

L'exporteur « donnees » (vérifié avec `build.js` sur un JSON indexé, avec image et virgule décimale, et un CSV à « ; » avec une cellule entre guillemets) :

`tools/site-retours/export.mjs` (kit « donnees »)
```js
// node tools/site-retours/export.mjs --out=<chemin du json hors dépôt>
// Exporteur de départ (vaevia exporter data) : des fichiers JSON ou CSV du projet → data.json du Wiki. À adapter :
// remplir SOURCES (un onglet par fichier), puis choisir les champs utiles à la décision (METHODE § 4, étape 1).
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TITRE = "Données du projet", IMAGE_MAX = 200 * 1024;
const CATS = null;   // types de retour du domaine, ex. [["fort","Trop fort"],["faible","Trop faible"],["texte","Texte"],["idee","Idée"],["autre","Autre"]]
// Une source par onglet. fichier : chemin depuis la racine du dépôt (.json ou .csv) ; chemin : où est la liste dans un
// JSON (« donnees.ennemis »), vide si le fichier est la liste ; id, nom : colonnes ou clés (id absent d'un objet indexé :
// la clé) ; champs : les colonnes montrées, dans l'ordre ([] : toutes les valeurs simples), ou { cle: "Libellé" } ;
// image : colonne d'un chemin d'image (relatif au fichier, ou au dépôt) ; texte : colonne d'une description courte.
const SOURCES = [
	// { fichier: "data/ennemis.json", chemin: "", onglet: "ennemis", libelle: "Ennemis", sorte: "ennemi", libelleSorte: "Ennemi",
	//   id: "id", nom: "nom", champs: { pv: "PV", vitesse: "Vitesse", degats: "Dégâts" }, image: "icone", texte: "description" },
];
const out = process.argv.find(a => a.startsWith("--out="))?.slice(6);
if (!out || path.resolve(out).startsWith(root + path.sep)) { console.error("--out=<chemin hors dépôt> obligatoire"); process.exit(2); }
if (!SOURCES.length) { console.error("SOURCES est vide : décrire les fichiers à lire en tête de cet exporteur"); process.exit(1); }
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml" };
const simple = v => ["string", "number", "boolean"].includes(typeof v);
const valeur = v => typeof v === "string" && /^-?\d+(?:[.,]\d+)?$/.test(v.trim()) ? Number(v.trim().replace(",", ".")) : v;
function csv(t) {   // séparateur deviné sur la première ligne (; , ou tabulation), guillemets doublés
	t = t.replace(/^﻿/, "");
	const sep = [";", "\t", ","].map(s => [s, (t.split(/\r?\n/)[0].match(new RegExp(s === "\t" ? "\t" : "\\" + s, "g")) || []).length]).sort((a, b) => b[1] - a[1])[0][0];
	const lignes = []; let l = [], c = "", q = false;
	for (let i = 0; i < t.length; i++) {
		const ch = t[i];
		if (q) { if (ch === '"' && t[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; }
		else if (ch === '"') q = true;
		else if (ch === sep) { l.push(c); c = ""; }
		else if (ch === "\n" || ch === "\r") { if (ch === "\r" && t[i + 1] === "\n") i++; l.push(c); c = ""; if (l.some(x => x !== "")) lignes.push(l); l = []; }
		else c += ch;
	}
	l.push(c); if (l.some(x => x !== "")) lignes.push(l);
	const [tete, ...reste] = lignes;
	return reste.map(r => Object.fromEntries(tete.map((h, k) => [h.trim(), r[k] ?? ""])));
}
let manquantes = 0;
function image(src, fichier) {
	if (!src || typeof src !== "string") return null;
	const cand = [path.resolve(path.dirname(fichier), src), path.resolve(root, src.replace(/^res:\/\//, ""))];
	const f = cand.find(x => fs.existsSync(x));
	const mime = f && MIME[path.extname(f).toLowerCase()];
	if (!f || !mime || fs.statSync(f).size > IMAGE_MAX) { manquantes++; return null; }
	return `data:${mime};base64,${fs.readFileSync(f).toString("base64")}`;
}
const kinds = {}, tabs = [];
for (const s of SOURCES) {
	const fichier = path.join(root, s.fichier);
	let liste = s.fichier.toLowerCase().endsWith(".csv") ? csv(fs.readFileSync(fichier, "utf8")) : JSON.parse(fs.readFileSync(fichier, "utf8"));
	for (const k of (s.chemin || "").split(".").filter(Boolean)) liste = liste?.[k];
	if (liste && !Array.isArray(liste) && typeof liste === "object") liste = Object.entries(liste).map(([k, v]) => ({ [s.id || "id"]: k, ...v }));
	if (!Array.isArray(liste)) { console.error(`${s.fichier} : liste introuvable (chemin « ${s.chemin || ""} »)`); process.exit(1); }
	const pris = new Set([s.id, s.nom, s.image, s.texte].filter(Boolean));
	const libelles = Array.isArray(s.champs) ? Object.fromEntries(s.champs.map(c => [c, c])) : s.champs && typeof s.champs === "object" ? s.champs : {};
	const items = liste.map((o, i) => {
		const id = String(o[s.id || "id"] ?? "");
		if (!id) { console.error(`${s.fichier} : élément ${i + 1} sans « ${s.id || "id"} »`); process.exit(1); }
		const cles = Object.keys(libelles).length ? Object.keys(libelles) : Object.keys(o).filter(k => !pris.has(k) && simple(o[k]));
		const fields = cles.filter(k => o[k] !== undefined && o[k] !== null && o[k] !== "").map(k => [String(libelles[k] || k[0].toUpperCase() + k.slice(1)), valeur(o[k])]).filter(([, v]) => simple(v));
		const im = s.image ? image(o[s.image], fichier) : null;
		return { id, kind: s.sorte, name: String(o[s.nom || "nom"] ?? id), ...(im ? { image: im } : {}), ...(fields.length ? { fields } : {}), ...(s.texte && o[s.texte] ? { text: String(o[s.texte]).slice(0, 600) } : {}) };
	});
	kinds[s.sorte] = s.libelleSorte || s.sorte;
	tabs.push({ id: s.onglet, label: s.libelle, intro: `Lu dans ${s.fichier}.`, sections: [{ id: "tous", title: s.libelle, items }] });
}
fs.writeFileSync(out, JSON.stringify({ title: TITRE, generated: new Date().toISOString(), kinds, ...(CATS ? { ui: { fb: { cats: CATS } } } : {}), tabs }, null, "\t"));
console.log(`export OK : ${tabs.length} onglets, ${tabs.reduce((n, t) => n + t.sections[0].items.length, 0)} éléments${manquantes ? `, ${manquantes} image(s) introuvable(s) ou trop lourde(s)` : ""} -> ${out}`);
```

## Images

Si les éléments du projet ont une image (icône, sprite, portrait, capture d'écran), la fiche la montre : champ `image` de l'élément, en URI `data:` (le serveur ne sert que le Wiki, sans fichier à côté).

- **Le fichier source** (`.png`, `.svg`…), jamais la ressource importée par le moteur : un clone neuf n'a pas le cache d'import (`.godot/` de Godot, `Library/` d'Unity), et l'exporteur tourne souvent dans un clone neuf.
- **Petite** : 64 à 128 px de côté, en PNG. Une icône de 96 px pèse de 2 à 6 Ko ; au-delà d'un Wiki de 2 Mo, le build prévient.
- **Pixel art** : réduire au plus proche voisin, et `"pixelArt": true` dans `data.json` (images affichées sans lissage).
- **Image agrandie** (facultatif) : `image_grande`, une seconde URI `data:` plus grande (512 px au plus), montrée au clic sur l'image de la fiche. Sans elle, le clic montre l'image de la fiche. À garder pour ce qui se juge en grand (sprite, portrait, écran) : le Wiki entier reste sous 16 Mio.
- **Image introuvable** : pas de champ `image`, la fiche reste lisible ; l'exporteur le dit dans son résumé (« 3 images introuvables »), sans échouer.
- **Jamais le chemin écrit en texte** dans `fields` (`["Icône", "res://…png"]`) : le build le signale (« image écrite comme du texte : … »).
- Vérifier le rendu : `vaevia preview`, puis regarder les captures (`METHODE.md` § 4).

**Godot 4** (vérifié avec Godot 4.7 dans un projet sans `.godot/`, lancé par `-s`) :
```gdscript
## Image en URI data: PNG, côté le plus long réduit à `taille` px. Lit le fichier source (png, jpg, webp, svg) par son
## chemin absolu : la texture importée n'existe pas dans un clone neuf, et un chemin res:// donnerait un avertissement.
static func image_data(chemin: String, taille := 96, pixel := false) -> String:
	if chemin.is_empty() or not FileAccess.file_exists(chemin):
		return ""
	var img := Image.load_from_file(ProjectSettings.globalize_path(chemin))
	if img == null or img.is_empty():
		return ""
	if img.is_compressed():
		img.decompress()
	var cote := maxi(img.get_width(), img.get_height())
	if cote > taille:
		var k := float(taille) / cote
		img.resize(maxi(1, roundi(img.get_width() * k)), maxi(1, roundi(img.get_height() * k)),
			Image.INTERPOLATE_NEAREST if pixel else Image.INTERPOLATE_LANCZOS)
	return "data:image/png;base64," + Marshalls.raw_to_base64(img.save_png_to_buffer())

## Chemin de l'image d'une ressource (.tres, .tscn) SANS la charger : ses dépendances, lues dans le fichier.
static func image_de(ressource: String) -> String:
	for dep in ResourceLoader.get_dependencies(ressource):
		var p: String = dep.get_slice("::", dep.get_slice_count("::") - 1)   # « res://… » ou « uid://…::Type::res://… »
		if p.get_extension().to_lower() in ["png", "jpg", "jpeg", "webp", "svg"]:
			return p
	return ""
```
Emploi : `"image": image_data(image_de(ITEMS_DIR + f))`, ou `image_data(String(ligne["icon"]))` pour un chemin lu dans un CSV ; n'ajouter la clé que si le résultat n'est pas vide.

**Node** (aucune dépendance : pas de redimensionnement ; une icône déjà petite, ou un SVG, passe telle quelle) :
```js
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml", ".gif": "image/gif" };
function imageData(fichier, max = 64 * 1024) {                 // chemin relatif à la racine du dépôt
  const p = path.join(root, fichier), type = MIME[path.extname(p).toLowerCase()];
  if (!type || !fs.existsSync(p)) return undefined;             // pas d'image : la fiche reste lisible
  const b = fs.readFileSync(p);
  if (b.length > max) { console.warn(`attention : ${fichier} : ${b.length} octets, trop lourd pour une icône`); return undefined; }
  return `data:${type};base64,${b.toString("base64")}`;
}
```
Une image plus lourde : une vignette faite par un outil que le projet a déjà, jamais une dépendance ajoutée pour cela.

**Python** (Pillow s'il est déjà là, sinon le fichier tel quel jusqu'à 64 Kio) :
```python
import base64, io, mimetypes
def image_data(chemin, taille=96):
    p = root / chemin
    if not p.is_file():
        return None                                   # pas d'image : la fiche reste lisible
    try:
        from PIL import Image
    except ImportError:
        if p.stat().st_size > 64 * 1024:
            return None
        return f"data:{mimetypes.guess_type(p.name)[0]};base64," + base64.b64encode(p.read_bytes()).decode()
    with Image.open(p) as im:
        im.thumbnail((taille, taille))                # pixel art : im.thumbnail((taille, taille), Image.Resampling.NEAREST)
        b = io.BytesIO(); im.save(b, "PNG")
    return "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()
```

**Unity** (voie 1) : lire le fichier source de l'asset, pas la texture importée (souvent illisible sans *Read/Write*) :
```csharp
// path : AssetDatabase.GetAssetPath(e.icon), relatif au projet (« Assets/…/epee.png »). Graphics.Blit : pas de -nographics.
static string ImageData(string path, int taille = 96) {
    var src = new Texture2D(2, 2);
    if (string.IsNullOrEmpty(path) || !File.Exists(path) || !src.LoadImage(File.ReadAllBytes(path))) return null;
    float k = Mathf.Min(1f, (float)taille / Mathf.Max(src.width, src.height));
    int w = Mathf.Max(1, Mathf.RoundToInt(src.width * k)), h = Mathf.Max(1, Mathf.RoundToInt(src.height * k));
    var rt = RenderTexture.GetTemporary(w, h); Graphics.Blit(src, rt);
    var avant = RenderTexture.active; RenderTexture.active = rt;
    var dst = new Texture2D(w, h, TextureFormat.RGBA32, false); dst.ReadPixels(new Rect(0, 0, w, h), 0, 0); dst.Apply();
    RenderTexture.active = avant; RenderTexture.ReleaseTemporary(rt);
    return "data:image/png;base64," + Convert.ToBase64String(dst.EncodeToPNG());
}
```
Voie 2 (lecture texte) : la fonction Node ci-dessus, avec le chemin retrouvé par le GUID de l'icône (le `.meta` qui porte ce `guid`).

## Godot 4 (GDScript, sans fenêtre)

Une scène dédiée (les autoloads du projet sont chargés, contrairement à `-s`) :

`tools/site-retours/export.tscn`
```
[gd_scene load_steps=2 format=3]
[ext_resource type="Script" path="res://tools/site-retours/export.gd" id="1"]
[node name="Export" type="Node"]
script = ExtResource("1")
```

`tools/site-retours/export.gd`
```gdscript
extends Node
## Export du Wiki : lit les vraies ressources du jeu et écrit data.json.
##   godot --headless --path . res://tools/site-retours/export.tscn -- --out=<chemin absolu du json, hors projet>

const ITEMS_DIR := "res://res/items/"

func _ready() -> void:
	var out := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="): out = a.substr(6)
	var root := ProjectSettings.globalize_path("res://")
	if out.is_empty() or out.begins_with("user://") or out.begins_with("res://") or out.simplify_path().begins_with(root.simplify_path()):
		push_error("export : --out=<chemin absolu hors projet> obligatoire"); get_tree().quit(2); return
	var items: Array = []
	for f in DirAccess.get_files_at(ITEMS_DIR):
		f = f.trim_suffix(".remap")
		if not f.ends_with(".tres"): continue
		var res: Resource = load(ITEMS_DIR + f)
		if res == null:                          # clone neuf sans import : voir plus bas
			push_error("export : %s illisible" % f); get_tree().quit(1); return
		var id := f.get_basename()               # ref stable : le nom de la ressource
		items.append({
			"id": id, "kind": "objet", "name": tr(res.display_name),
			"fields": [["Prix", res.price], ["Effet", res.describe()]],   # la fonction du jeu, pas une copie
		})
	var data := {
		"title": ProjectSettings.get_setting("application/config/name"),
		"generated": Time.get_datetime_string_from_system(true) + "Z",
		"kinds": {"objet": "Objet"},
		"tabs": [{"id": "objets", "label": "Objets", "sections": [{"id": "tous", "title": "Tous les objets", "items": items}]}],
	}
	var file := FileAccess.open(out, FileAccess.WRITE)
	if file == null:
		push_error("export : écriture impossible de %s" % out); get_tree().quit(1); return
	file.store_string(JSON.stringify(data, "\t"))
	file.close()
	print("export OK : %d objets -> %s" % [items.size(), out])
	get_tree().quit(0)
```
- Si le jeu charge une sauvegarde au démarrage (autoload), prévoir un mode « contrôle » qui ne lit ni n'écrit la vraie sauvegarde, et le vérifier dans l'exporteur avant tout.
- Un `Dictionary` ou une `Resource` mis tel quel dans `fields` est refusé : extraire les valeurs une à une.
- **Clone neuf** (pas de `.godot/`) : `load()` d'une ressource qui référence une texture, un son ou une scène importés rend `null` (« No loader found »). Lancer une fois `godot --headless --path . --import` (vérifié avec Godot 4.7 : crée `.godot/`, ignoré par Git, et les `.import` absents à côté des sources ; il crée aussi un `.uid` à côté de chaque script qui n'en a pas : s'ils ne sont pas suivis par Git, ils restent hors de la liste des fichiers à commiter avec le Wiki), ou lire ce qu'il faut sans charger ces ressources (CSV, `image_de()` ci-dessus). Un `null` arrête l'export avec un message, jamais une fiche vide en silence.
- Images : section « Images » ci-dessus (`image_data()`, `image_de()`).
- Windows : `godot_console.exe` pour voir la sortie.

## Unity

Deux voies. La première donne les valeurs **calculées** (méthodes, propriétés) ; la seconde, seulement les valeurs **sérialisées**, mais marche éditeur ouvert.

**Piège** : `-batchmode` refuse de démarrer si le projet est déjà ouvert dans l'éditeur. Fermer Unity, ou appeler la même fonction depuis un menu de l'éditeur (`[MenuItem]` ci-dessous), ou prendre la voie texte.

### Voie 1 : script d'éditeur C# (batchmode ou menu)

`Assets/Editor/SiteRetoursExport.cs`
```csharp
// Unity.exe -batchmode -quit -projectPath <projet> -executeMethod SiteRetoursExport.Run -out=<chemin du json hors projet> -logFile -
using System; using System.Collections.Generic; using System.Globalization; using System.IO; using System.Text;
using UnityEditor; using UnityEngine;

public static class SiteRetoursExport {
    public static void Run() {
        string outPath = null;
        foreach (var a in Environment.GetCommandLineArgs()) if (a.StartsWith("-out=")) outPath = a.Substring(5);
        int code = Export(outPath);
        EditorApplication.Exit(code);   // sans Exit, un échec sortirait quand même avec 0
    }

    [MenuItem("Tools/Site de retours/Exporter data.json")]
    static void FromMenu() {
        var p = EditorUtility.SaveFilePanel("data.json du Wiki (hors projet)", "", "data.json", "json");
        if (!string.IsNullOrEmpty(p)) Export(p);
    }

    static int Export(string outPath) {
        var project = Path.GetFullPath(Path.Combine(Application.dataPath, ".."));
        if (string.IsNullOrEmpty(outPath) || Path.GetFullPath(outPath).StartsWith(project, StringComparison.OrdinalIgnoreCase)) {
            Debug.LogError("export : -out=<chemin hors projet> obligatoire"); return 2;
        }
        try {
            var items = new List<string>();
            foreach (var guid in AssetDatabase.FindAssets("t:EnemyData")) {         // le type du projet
                var e = AssetDatabase.LoadAssetAtPath<EnemyData>(AssetDatabase.GUIDToAssetPath(guid));
                items.Add(Obj(
                    ("id", Str(guid)),                       // ref stable : le GUID survit à un renommage
                    ("kind", Str("ennemi")), ("name", Str(e.displayName)), ("subtitle", Str(e.name)),
                    ("fields", Arr(Field("PV", e.maxHp), Field("Dégâts", e.Damage()), Field("Vitesse", e.speed)))));   // e.Damage() : la méthode du jeu
            }
            var json = Obj(
                ("title", Str(Application.productName)), ("generated", Str(DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ"))),
                ("kinds", Obj(("ennemi", Str("Ennemi")))),
                ("tabs", Arr(Obj(("id", Str("ennemis")), ("label", Str("Ennemis")),
                    ("sections", Arr(Obj(("id", Str("tous")), ("title", Str("Ennemis")), ("items", Arr(items.ToArray())))))))));
            File.WriteAllText(outPath, json, new UTF8Encoding(false));
            Debug.Log($"export OK : {items.Count} ennemis -> {outPath}");
            return 0;
        } catch (Exception ex) { Debug.LogException(ex); return 1; }
    }

    // JSON à la main : JsonUtility ne sait ni les dictionnaires ni les listes hétérogènes.
    static string Str(string s) {
        var b = new StringBuilder("\"");
        foreach (var c in s ?? throw new Exception("texte nul")) {
            if (c == '"' || c == '\\') b.Append('\\').Append(c);
            else if (c == '\n') b.Append("\\n");
            else if (c < 0x20) b.Append("\\u").Append(((int)c).ToString("x4"));
            else b.Append(c);
        }
        return b.Append('"').ToString();
    }
    static string Val(object v) {
        switch (v) {
            case string s: return Str(s);
            case bool x: return x ? "true" : "false";
            case float f when !float.IsNaN(f) && !float.IsInfinity(f): return f.ToString("R", CultureInfo.InvariantCulture);
            case double d when !double.IsNaN(d) && !double.IsInfinity(d): return d.ToString("R", CultureInfo.InvariantCulture);
            case int i: return i.ToString(CultureInfo.InvariantCulture);
            default: throw new Exception("valeur non exportable : " + v);
        }
    }
    static string Field(string label, object v) => "[" + Str(label) + "," + Val(v) + "]";
    static string Arr(params string[] xs) => "[" + string.Join(",", xs) + "]";
    static string Obj(params (string k, string v)[] kv) { var p = new List<string>(); foreach (var (k, v) in kv) p.Add(Str(k) + ":" + v); return "{" + string.Join(",", p) + "}"; }
}
```
Lancement : `"<Unity>/Editor/Unity.exe" -batchmode -quit -projectPath . -executeMethod SiteRetoursExport.Run -out=<travail>/data.json -logFile -`. Lire la sortie (`-logFile -`) : une erreur de compilation du projet empêche l'export.

### Voie 2 : lecture texte des `.asset` (Node, éditeur ouvert)

Possible seulement si le projet sérialise en texte (*Project Settings > Editor > Asset Serialization : Force Text*, le réglage par défaut). Limites : valeurs **brutes** telles que sérialisées (pas de propriété calculée, pas de formule), références vers d'autres assets sous forme de GUID, noms de champ C# (`maxHp`) plutôt que libellés de l'inspecteur.

`tools/site-retours/export-unity-yaml.mjs`
```js
// node tools/site-retours/export-unity-yaml.mjs --out=<chemin du json hors dépôt>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const out = process.argv.find(a => a.startsWith("--out="))?.slice(6);
if (!out || path.resolve(out).startsWith(root + path.sep)) { console.error("--out=<chemin hors dépôt> obligatoire"); process.exit(2); }
const DIR = path.join(root, "Assets/Data/Enemies");
// GUID du script EnemyData.cs, lu dans son .meta : seuls les assets de ce type sont exportés.
const SCRIPT_GUID = fs.readFileSync(path.join(root, "Assets/Scripts/EnemyData.cs.meta"), "utf8").match(/^guid: (\w+)/m)[1];
const scalar = v => { v = v.trim(); return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v.replace(/^"(.*)"$/, "$1"); };
const items = [];
for (const f of fs.readdirSync(DIR).filter(f => f.endsWith(".asset")).sort()) {
  const y = fs.readFileSync(path.join(DIR, f), "utf8");
  if (!y.includes(`guid: ${SCRIPT_GUID}`)) continue;
  const o = Object.fromEntries([...y.matchAll(/^  (\w+): (.*)$/gm)].map(m => [m[1], scalar(m[2])]));   // champs de premier niveau
  const guid = fs.readFileSync(path.join(DIR, f + ".meta"), "utf8").match(/^guid: (\w+)/m)[1];      // ref stable
  items.push({ id: guid, kind: "ennemi", name: o.displayName || o.m_Name, subtitle: o.m_Name,
    fields: [["PV", o.maxHp], ["Dégâts", o.damage], ["Vitesse", o.speed]] });
}
fs.writeFileSync(out, JSON.stringify({ title: "Mon jeu", generated: new Date().toISOString(), kinds: { ennemi: "Ennemi" },
  tabs: [{ id: "ennemis", label: "Ennemis", sections: [{ id: "tous", title: "Ennemis", items }] }] }, null, "\t"));
console.log(`export OK : ${items.length} ennemis -> ${out}`);
```
Une valeur absente (champ renommé) donne `undefined`, que le build refuse : c'est voulu.

## Écrans (captures du logiciel)

L'onglet « Écrans » (`METHODE.md` § 4, étape 1) montre chaque écran ou interface du logiciel, capturé par un script à partir du vrai logiciel. Il est à proposer pour toute application, tout jeu, tout logiciel avec une interface.

- **En galerie** (`galerie: true` sur l'onglet, `site/SCHEMA.md`) : les captures passent devant, en grand, et le reste de la fiche se replie sous « Détails ». L'équipe parcourt les écrans comme des images : d'un clic, la capture s'agrandit ; les flèches passent à l'écran précédent ou suivant ; un clic sur l'image pose un retour à cet endroit. C'est ce qu'il faut pour commenter un logiciel : une fiche où le code passe devant l'image ne s'exploite pas.

- **Une fiche par écran** : `id` stable (la route, le nom de la scène, l'id de la fenêtre), `kind: "ecran"`, `image` (vignette de 320 px) et `image_grande` (1280 px au plus, montrée au clic), des champs (route ou scène, comment on y arrive), un `text` court, et des `links` vers les fiches de ce qu'il montre.
- **La liste des écrans vient du projet** quand c'est possible : routes du routeur, scènes du jeu, fenêtres déclarées. Sinon, une petite liste dans `tools/site-retours/ecrans.json` (id, chemin ou scène, élément à attendre), tenue dans le dépôt.
- **Données de démonstration seulement** : aucune capture sur une base réelle ni sur un compte réel. Une capture peut montrer une donnée personnelle ou un secret ; regarde-les avant d'envoyer.
- **Poids** : WebP pour la grande image (60 à 100 Kio pour 1280 × 800), vignette de 6 à 10 Kio. Trente écrans font environ 3 Mio ; le Wiki entier reste sous 16 Mio.
- **Deux temps** : le script de captures écrit `ecrans.json` dans le dossier de travail (hors du dépôt) ; l'exporteur le lit et ajoute l'onglet. Les captures se refont quand l'interface change, pas à chaque publication.
- **Le logiciel à lancer** (moteur, exécutable de l'application, navigateur) : `vaevia executable <nom>` donne son chemin sur ce poste (enregistré, sinon le `PATH`). Introuvable : `METHODE.md` § 4, « Logiciel à lancer » (le chercher dans ce que dit le projet, mettre en place le script de capture, sinon demander le chemin à l'humain). Les fiches sans image ne viennent qu'en dernier, quand l'humain a dit « sans » ou sous la veille, et le compte rendu le dit.

**Application web** (vérifié avec Edge sur une page servie en local : 3 écrans, 237 Kio). Le script ouvre Edge ou Chrome sans fenêtre par le protocole DevTools, sans dépendance. Il attend l'élément voulu, puis prend la grande image et la vignette par `Page.captureScreenshot` avec `clip.scale`. L'application doit tourner (`--base`).

`tools/site-retours/captures-ecrans.mjs`
```js
// node tools/site-retours/captures-ecrans.mjs --out=<dossier hors dépôt> [--base=http://127.0.0.1:5173]
// Captures des écrans d'une application web, avec Edge ou Chrome sans fenêtre (protocole DevTools, aucune dépendance).
// Écrit <out>/ecrans.json : { "<id>": { "image": "data:image/webp…", "image_grande": "data:image/webp…" } }, que
// l'exporteur lit pour l'onglet « Écrans ». L'application tourne sur des données de démonstration, jamais réelles.
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { spawn } from "node:child_process";
const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const out = arg("out"), base = (arg("base") || "http://127.0.0.1:5173").replace(/\/+$/, "");
if (!out) { console.error("--out=<dossier hors dépôt> obligatoire"); process.exit(2); }
// Les écrans : id stable (ref de la fiche), chemin à ouvrir, et au besoin un sélecteur à attendre. À lire dans le routeur
// de l'application quand c'est possible plutôt qu'à recopier ; ici, une liste tenue dans le dépôt.
const ECRANS = JSON.parse(fs.readFileSync(new URL("./ecrans.json", import.meta.url), "utf8"));   // [{ id, chemin, attendre? }]
const LARGEUR = 1280, HAUTEUR = 800, PETITE = 0.25;   // image_grande 1280 × 800 ; image 320 × 200
const NAV = process.env.OUTIL_NAVIGATEUR || ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "/usr/bin/chromium", "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p => fs.existsSync(p));
if (!NAV) { console.error("Edge ou Chrome introuvable (OUTIL_NAVIGATEUR=<chemin>)"); process.exit(1); }
const profil = fs.mkdtempSync(path.join(os.tmpdir(), "captures-"));
const nav = spawn(NAV, ["--headless=new", "--disable-gpu", "--no-first-run", "--hide-scrollbars", "--remote-debugging-port=0", `--user-data-dir=${profil}`, `--window-size=${LARGEUR},${HAUTEUR}`, "about:blank"], { stdio: "ignore" });
const pause = ms => new Promise(r => setTimeout(r, ms));
let ws; for (let i = 0; i < 100 && !ws; i++) { try { const [p, c] = fs.readFileSync(path.join(profil, "DevToolsActivePort"), "utf8").split(/\r?\n/); if (p && c) ws = `ws://127.0.0.1:${p}${c}`; } catch { } await pause(150); }
const sock = new WebSocket(ws); await new Promise((ok, ko) => { sock.onopen = ok; sock.onerror = ko; });
let n = 0; const att = new Map();
sock.onmessage = e => { const m = JSON.parse(String(e.data)); if (m.id && att.has(m.id)) { const a = att.get(m.id); att.delete(m.id); m.error ? a.ko(new Error(m.error.message)) : a.ok(m.result || {}); } };
const cdp = (method, params = {}, sessionId) => new Promise((ok, ko) => { const id = ++n; att.set(id, { ok, ko }); sock.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
const { targetId } = await cdp("Target.createTarget", { url: "about:blank" });
const { sessionId } = await cdp("Target.attachToTarget", { targetId, flatten: true });
const s = (m, p) => cdp(m, p, sessionId);
await s("Page.enable"); await s("Runtime.enable");
await s("Emulation.setDeviceMetricsOverride", { width: LARGEUR, height: HAUTEUR, deviceScaleFactor: 1, mobile: false });
const res = {}; let ratees = 0;
for (const e of ECRANS) {
	try {
		await s("Page.navigate", { url: base + e.chemin });
		for (let i = 0; i < 50; i++) { const r = await s("Runtime.evaluate", { expression: `document.readyState === "complete" && ${e.attendre ? `!!document.querySelector(${JSON.stringify(e.attendre)})` : "true"}`, returnByValue: true }); if (r.result.value) break; await pause(100); }
		await pause(300);   // polices, animations d'entrée
		const clip = { x: 0, y: 0, width: LARGEUR, height: HAUTEUR };
		const g = await s("Page.captureScreenshot", { format: "webp", quality: 80, clip: { ...clip, scale: 1 } });
		const p = await s("Page.captureScreenshot", { format: "webp", quality: 85, clip: { ...clip, scale: PETITE } });
		res[e.id] = { image: "data:image/webp;base64," + p.data, image_grande: "data:image/webp;base64," + g.data };
	} catch (err) { ratees++; console.error(`écran ${e.id} : ${err.message}`); }
}
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "ecrans.json"), JSON.stringify(res));
await cdp("Browser.close").catch(() => { }); nav.kill(); await pause(300); fs.rmSync(profil, { recursive: true, force: true });
const octets = Object.values(res).reduce((t, x) => t + x.image.length + x.image_grande.length, 0);
console.log(`captures OK : ${Object.keys(res).length} écrans${ratees ? `, ${ratees} ratés` : ""}, ${Math.round(octets / 1024)} Kio -> ${path.join(out, "ecrans.json")}`);
process.exit(ratees ? 1 : 0);
```

`tools/site-retours/ecrans.json` (exemple) : `[{ "id": "accueil", "chemin": "/", "attendre": "main" }, { "id": "reglages", "chemin": "/#/reglages", "attendre": "form" }]`.

**Godot 4** (vérifié avec Godot 4.7.2 sur un projet de deux scènes). Il faut une fenêtre : `--headless` n'a pas de rendu, donc pas d'image. `--position -3000,-3000` la met hors de l'écran. Sur une CI : un affichage virtuel (`xvfb-run`). Le script instancie chaque scène, attend quelques images, lit le viewport, et écrit une vignette PNG et une grande image WebP.

```
godot --path . --position -3000,-3000 -s res://tools/site-retours/captures.gd -- --out=<dossier de travail>
```
Godot hors du `PATH` : `vaevia executable godot` donne son chemin sur ce poste ; introuvable, `METHODE.md` § 4, « Logiciel à lancer ». Dans `publier.exporteur`, garde le nom nu (`"godot"`) : `vaevia publish` lance le chemin enregistré.

`tools/site-retours/captures.gd`
```gdscript
## Captures des écrans du jeu pour l'onglet « Écrans » du Wiki. Avec une fenêtre (le mode --headless n'a pas de rendu) :
##   godot --path . -s res://tools/site-retours/captures.gd -- --out=<dossier hors du projet>
## Écrit <out>/ecrans.json : { "<id>": { "image": "data:image/png;base64,…", "image_grande": "data:image/webp;base64,…" } }.
extends SceneTree

const ECRANS := [ # id stable (ref de la fiche) et scène ; à lire dans la liste des scènes du jeu quand c'est possible
	{ "id": "menu", "scene": "res://scenes/menu.tscn" },
	{ "id": "jeu", "scene": "res://scenes/jeu.tscn" },
]
const PETITE := 320
const GRANDE := 1280

func _initialize() -> void:
	_capturer.call_deferred()

func _capturer() -> void:
	var out := ""
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="): out = a.substr(6)
	if out == "":
		push_error("--out=<dossier hors du projet> obligatoire"); quit(2); return
	DirAccess.make_dir_recursive_absolute(out)
	var res := {}
	for e in ECRANS:
		var s: Node = load(e.scene).instantiate()
		root.add_child(s)
		for i in 5: await process_frame          # quelques images : mise en page, polices
		await RenderingServer.frame_post_draw
		var img := root.get_viewport().get_texture().get_image()
		var g := img.duplicate() as Image
		if g.get_width() > GRANDE: g.resize(GRANDE, int(g.get_height() * GRANDE / g.get_width()), Image.INTERPOLATE_LANCZOS)
		var p := img.duplicate() as Image
		p.resize(PETITE, int(p.get_height() * PETITE / p.get_width()), Image.INTERPOLATE_LANCZOS)
		res[e.id] = { "image": "data:image/png;base64," + Marshalls.raw_to_base64(p.save_png_to_buffer()),
			"image_grande": "data:image/webp;base64," + Marshalls.raw_to_base64(g.save_webp_to_buffer(true, 0.8)) }
		s.queue_free()
		await process_frame
	var f := FileAccess.open(out.path_join("ecrans.json"), FileAccess.WRITE)
	f.store_string(JSON.stringify(res)); f.close()
	print("captures OK : %d écrans -> %s" % [res.size(), out.path_join("ecrans.json")])
	quit(0)
```

Pour une scène qui demande un état (une partie en cours, un inventaire rempli), le script la prépare avant la capture, avec les fonctions du jeu et des données de démonstration. Unity : même principe, avec `ScreenCapture.CaptureScreenshotAsTexture()` dans un script d'éditeur lancé en mode lecture (non vérifié ici).

**Logiciel de bureau Windows** (Win32, WinForms, WPF, Qt… ; vérifié avec la Table des caractères de Windows 11, sous Windows PowerShell 5.1 et PowerShell 7 : 2 écrans, 252 Kio). Pas de dépendance : le script lance l'exécutable, attend sa fenêtre, la met à 1280 × 800, la capture par `PrintWindow` (même cachée derrière une autre fenêtre), retire la bordure invisible de Windows, puis ferme le logiciel. Un écran = un lancement, avec ses arguments (un fichier de démonstration à ouvrir, une vue). Il faut une session Windows ouverte. Le chemin de l'exécutable vient d'`vaevia executable <nom>` ; le script ne le cherche pas lui-même.

```
vaevia executable appli
pwsh -NoProfile -File tools/site-retours/captures-fenetre.ps1 -Exe "<chemin affiché>" -Out <dossier de travail>
```
Sans PowerShell 7 (`pwsh`) : `powershell -NoProfile -ExecutionPolicy Bypass -File …`. Windows PowerShell 5.1 lit un script sans BOM comme de l'ANSI et casse les accents : enregistre le fichier en UTF-8 **avec BOM**. Une application qui ouvre sa fenêtre par un lanceur (autre processus) : donne l'exécutable de l'application elle-même. Une fenêtre dessinée par le GPU (jeu, Electron) peut sortir noire : pour un jeu, le script du moteur (Godot plus haut) ; pour Electron, le navigateur sur sa page.

`tools/site-retours/ecrans-fenetre.json` (exemple) : `[{ "id": "principal", "attendre": 2 }, { "id": "reglages", "args": ["--demo", "--vue=reglages"], "attendre": 3 }]`.

`tools/site-retours/captures-fenetre.ps1`
```powershell
# powershell -NoProfile -ExecutionPolicy Bypass -File tools/site-retours/captures-fenetre.ps1 -Exe <chemin> -Out <dossier hors dépôt>
# Captures des écrans d'un logiciel de bureau Windows (Win32, WinForms, WPF, Qt…) pour l'onglet « Écrans » du Wiki :
# lance l'exécutable, attend sa fenêtre, la capture (PrintWindow, même cachée derrière une autre), puis le ferme.
# Un écran = un lancement, avec ses arguments (ouvrir un fichier de démonstration, une vue). Écrit <Out>/ecrans.json :
# { "<id>": { "image": "data:image/png;base64,…", "image_grande": "data:image/jpeg;base64,…" } }, que l'exporteur lit.
# Données de démonstration seulement : jamais un fichier ni un compte réel. Il faut une session ouverte (un bureau).
param(
	[Parameter(Mandatory = $true)][string]$Exe,   # chemin donné par « vaevia executable <nom> »
	[Parameter(Mandatory = $true)][string]$Out,
	[int]$Largeur = 1280, [int]$Hauteur = 800, [int]$Petite = 320
)
$ErrorActionPreference = "Stop"
if (-not (Test-Path -LiteralPath $Exe -PathType Leaf)) { Write-Error "exécutable introuvable : $Exe (vaevia executable <nom> <chemin>)"; exit 1 }
# Les écrans : id stable (ref de la fiche), arguments, attente en secondes ; liste tenue dans le dépôt, à côté du script.
$ecrans = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot "ecrans-fenetre.json") | ConvertFrom-Json   # [{ id, args?, attendre? }]
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Fen {
	[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
	[DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int l, int ht, bool r);
	[DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
	[DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint f);
	[DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int t);
	[StructLayout(LayoutKind.Sequential)] public struct RECT { public int Gauche, Haut, Droite, Bas; }
}
"@
[void][Fen]::SetProcessDPIAware()   # tailles en pixels réels, même avec une mise à l'échelle de 125 ou 150 %
function En-Base64([System.Drawing.Bitmap]$b, [string]$format) {
	$m = New-Object System.IO.MemoryStream
	if ($format -eq "jpeg") {
		$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
		$p = New-Object System.Drawing.Imaging.EncoderParameters 1
		$p.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 80L
		$b.Save($m, $codec, $p)
	} else { $b.Save($m, [System.Drawing.Imaging.ImageFormat]::Png) }
	"data:image/$format;base64," + [Convert]::ToBase64String($m.ToArray())
}
function Reduite([System.Drawing.Bitmap]$b, [int]$l) {
	if ($b.Width -le $l) { return $b }
	$r = New-Object System.Drawing.Bitmap $l, ([int]($b.Height * $l / $b.Width))
	$g = [System.Drawing.Graphics]::FromImage($r); $g.InterpolationMode = "HighQualityBicubic"; $g.DrawImage($b, 0, 0, $r.Width, $r.Height); $g.Dispose()
	$r
}
$res = [ordered]@{}; $ratees = 0
foreach ($e in $ecrans) {
	$proc = $null
	try {
		$a = @{ FilePath = $Exe; PassThru = $true }
		if ($e.args) { $a.ArgumentList = @($e.args) }
		$proc = Start-Process @a
		$h = [IntPtr]::Zero
		for ($i = 0; $i -lt 100 -and $h -eq [IntPtr]::Zero; $i++) { Start-Sleep -Milliseconds 150; $proc.Refresh(); $h = $proc.MainWindowHandle }
		if ($h -eq [IntPtr]::Zero) { throw "aucune fenêtre au bout de 15 s (un lanceur qui ouvre un autre processus ? lancer l'exécutable de l'application elle-même)" }
		[void][Fen]::MoveWindow($h, 0, 0, $Largeur, $Hauteur, $true)
		Start-Sleep -Seconds ([double]($(if ($e.attendre) { $e.attendre } else { 2 })))   # mise en page, chargement
		$r = New-Object Fen+RECT; [void][Fen]::GetWindowRect($h, [ref]$r)
		$b = New-Object System.Drawing.Bitmap ($r.Droite - $r.Gauche), ($r.Bas - $r.Haut)
		$g = [System.Drawing.Graphics]::FromImage($b); $dc = $g.GetHdc()
		$ok = [Fen]::PrintWindow($h, $dc, 2)   # 2 : PW_RENDERFULLCONTENT (fenêtres dessinées par le GPU)
		$g.ReleaseHdc($dc); $g.Dispose()
		if (-not $ok) { throw "PrintWindow a échoué" }
		# Sans la bordure invisible de Windows 10 et 11 (quelques pixels noirs autour) : le cadre visible seulement.
		$v = New-Object Fen+RECT
		if ([Fen]::DwmGetWindowAttribute($h, 9, [ref]$v, 16) -eq 0) {
			$zone = New-Object System.Drawing.Rectangle ($v.Gauche - $r.Gauche), ($v.Haut - $r.Haut), ($v.Droite - $v.Gauche), ($v.Bas - $v.Haut)
			if ($zone.Width -gt 0 -and $zone.Height -gt 0 -and $zone.Right -le $b.Width -and $zone.Bottom -le $b.Height) { $b = $b.Clone($zone, $b.PixelFormat) }
		}
		$res[$e.id] = [ordered]@{ image = En-Base64 (Reduite $b $Petite) "png"; image_grande = En-Base64 (Reduite $b $Largeur) "jpeg" }
	} catch { $ratees++; Write-Warning "écran $($e.id) : $($_.Exception.Message)" }
	finally { if ($proc -and -not $proc.HasExited) { Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue } }
}
New-Item -ItemType Directory -Force -Path $Out | Out-Null
$f = Join-Path $Out "ecrans.json"
[System.IO.File]::WriteAllText($f, ($res | ConvertTo-Json -Depth 4 -Compress), (New-Object System.Text.UTF8Encoding $false))
$ko = [int](($res.Values | ForEach-Object { $_.image.Length + $_.image_grande.Length } | Measure-Object -Sum).Sum / 1024)
Write-Output ("captures OK : {0} écrans{1}, {2} Kio -> {3}" -f $res.Count, $(if ($ratees) { ", $ratees ratés" } else { "" }), $ko, $f)
exit $(if ($ratees) { 1 } else { 0 })
```

**Dans l'exporteur** : lire `ecrans.json` s'il existe (son chemin en option, dans le dossier de travail), et ajouter l'onglet.
```js
const captures = fs.existsSync(cheminEcrans) ? JSON.parse(fs.readFileSync(cheminEcrans, "utf8")) : {};
tabs.push({ id: "ecrans", label: "Écrans", galerie: true, intro: "Chaque écran du logiciel, capturé sur des données de démonstration. Clique sur une capture pour l'agrandir, passer d'un écran à l'autre et poser un retour à l'endroit voulu.",
  sections: [{ id: "tous", title: "Écrans", items: ECRANS.map(e => ({ id: e.id, kind: "ecran", name: e.nom || e.id,
    ...(captures[e.id] ? { image: captures[e.id].image, image_grande: captures[e.id].image_grande } : {}),
    fields: [["Accès", e.chemin || e.scene]], ...(e.texte ? { text: e.texte } : {}), wide: false })) }] });
kinds.ecran = "Écran";
```
Une fiche sans capture reste utile (son nom, son accès, ses retours) ; le résumé de l'exporteur compte les écrans sans image.

## Code existant (C++ / Qt) : la carte d'un logiciel qui vit, et ce qu'en reprend une nouvelle version

Pour un logiciel existant, souvent ancien, que l'équipe maintient et fait évoluer, avec parfois une nouvelle version développée à côté qui n'en reprendra qu'une partie : `METHODE.md` § 4, « Code existant ». Le Wiki montre ce que le logiciel fait et comment il est construit. L'équipe y signale bugs et évolutions de l'ancien, et, s'il y a une nouvelle version (`NOUVELLE_VERSION`), dit fiche par fiche ce qu'elle reprend, revoit ou laisse à l'ancien.

- **Six onglets** : Écrans en galerie (la capture en grand ; sous « Détails », le formulaire `.ui` ou le fichier QML : titre, boutons, textes affichés, composants, classes qui le portent), Fonctions (les actions des menus et barres d'outils : libellé, menu, raccourci), Classes (rangées par module, avec héritage, signaux, slots, propriétés, liens vers leurs écrans et leurs tests), Tests (une suite par fiche, ses cas, les classes qu'elle vise), Configuration (fichiers de configuration, réglages `QSettings`, options de la ligne de commande, variables d'environnement, options de construction, constantes, variables globales), Dépendances (sous-modules et leur commit fixé, modules Qt, bibliothèques, cibles de construction).
- **Tests reconnus** : QTest (`QTEST_MAIN`, ou un `main` à soi qui appelle `QTest::qExec`), GoogleTest, Catch2, doctest, Boost.Test, Qt Quick Test, pytest, unittest, Squish ; plus les tests que la construction déclare (`add_test`, `gtest_discover_tests`, `CONFIG += testcase`). Un fichier rangé comme un test (dossier `tests`, nom `tst_*`…) sans cadre reconnu a sa fiche « sans cadre reconnu » ; rien trouvé : une fiche le dit. L'onglet Tests n'est jamais absent. Un cadre maison : l'apprendre à l'exporteur (`EST_TEST` et la boucle des tests).
- **Lu, pas lancé** : l'exporteur lit les sources sans rien compiler. Les tests ne sont pas exécutés ; la fiche le dit. Les lancer (`ctest`) demande l'accord de l'humain et un build.
- **Noms et structure, plus les valeurs de configuration** : ni corps de fonction, ni commentaires en masse (la première phrase du commentaire de doc d'une classe au plus, `RESUMES`), ni adresse de dépôt d'un sous-module (son nom seul). L'onglet Configuration montre les valeurs écrites dans le dépôt (`VALEURS`, `true` par défaut). Une valeur qui ressemble à une adresse (IP, URL, nom de machine, e-mail), ou dont le nom évoque un secret, est remplacée par « (masqué) ». C'est une politesse, pas une protection : une constante au nom anodin peut tenir une valeur sensible. L'agent relit l'onglet avant de publier ; `VALEURS = false` n'exporte que les noms.
- **Constantes et variables globales** : lues par motifs, sans compiler (déclarations hors des fonctions, membres `static` des classes, `#define`, `Q_GLOBAL_STATIC`). Une déclaration trop compliquée (macro, pointeur de fonction, lambda) est laissée de côté plutôt que mal lue : il peut en manquer, l'intro de l'onglet le dit.
- **Rien d'inventé** : pas de champ « équivalent dans la nouvelle version » rempli par l'agent. L'équipe le dit dans ses retours ; une proposition de l'agent va en point « À valider » des notes.
- **Gros projet** : au-delà de `FICHES_MAX` classes (600), une fiche par module avec le tableau de ses classes. Vérifié avec 300 classes : le Wiki pèse moins de 1 Mio.
- **Captures** : les fiches Écrans prennent l'image de `ecrans.json` (recette « Logiciel de bureau Windows », id = nom du formulaire), ou le PNG `ecrans-ui/<formulaire>.png` du dossier de travail (programme `QUiLoader` ci-dessous).
- **Autre pile** (Java, C#, Rust, Delphi…) : mêmes onglets, même forme ; ce qui change, c'est où lire les écrans, les tests et les dépendances.

`tools/site-retours/export-code.mjs` (vérifié avec `build.js` sur un projet Qt fabriqué pour le test : formulaires, QML, 300 classes, QTest avec et sans `QTEST_MAIN`, GoogleTest, Catch2, Boost.Test, Qt Quick Test, Squish, pytest, CMake, qmake, vcpkg, Conan, sous-module, fichiers ini et json, `QSettings`, constantes et variables globales)
```js
// node tools/site-retours/export-code.mjs --out=<chemin du json hors dépôt>
// Carte d'un logiciel existant en C++ / Qt, pour ceux qui le maintiennent et le font évoluer, et pour dire ce que reprend
// une nouvelle version développée à côté, s'il y en a une : écrans (.ui, .qml), fonctions
// (actions des menus), classes par module, tests, dépendances et sous-modules. Lit les sources sans compiler ni lancer
// quoi que ce soit. Exporte des noms et la structure (ni corps de fonction, ni adresse de dépôt), et, dans l'onglet
// Configuration, les valeurs écrites dans le dépôt (VALEURS). À adapter :
// les réglages ci-dessous, puis les champs utiles à l'équipe (METHODE § 4, « Code existant »).
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url"; import { execFileSync } from "node:child_process";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TITRE = "Application existante";
// Dossiers et fichiers à ne pas lire : build, code généré par Qt (moc_, ui_, qrc_), code tiers. Les sous-modules
// (.gitmodules) sont exclus d'office : ils figurent dans l'onglet Dépendances.
const IGNORER = /(^|\/)(\.[^/]+|build[^/]*|out|bin|debug|release|node_modules|third_?party|3rd_?party|vendor|external|tools\/site-retours)(\/|$)|(^|\/)(moc|ui|qrc)_[^/]*$/i;
const MODULE = rel => rel.split("/").slice(0, -1).slice(0, 2).join("/") || "racine";   // section d'une classe : ses deux premiers dossiers
const EST_TEST = rel => /(^|\/)(tests?|unittests?|autotests?)\//i.test(rel) || /(^|\/)(tst_|test_)[^/]*$|_test\.[a-z]+$/i.test(rel);
const FICHES_MAX = 600;   // plus de classes que ça : une fiche par module, avec le tableau de ses classes
const RESUMES = true;     // première phrase du commentaire /** … */ ou /// juste avant une classe (200 caractères au plus)
// Onglet Configuration : valeurs des constantes, des réglages et des fichiers de configuration, telles qu'écrites dans
// le dépôt. false : les noms seuls. Une valeur qui ressemble à une adresse (IP, URL, nom de machine, e-mail) ou dont le
// nom évoque un secret est masquée ; c'est une politesse, pas une protection : une constante au nom anodin peut tenir
// une adresse ou une valeur sensible. Lire l'onglet avant de publier (METHODE § 9).
const VALEURS = true;
// Nouvelle version développée à côté (sa pile, ex. "React + Rust") ; "" s'il n'y en a pas. Seulement si l'humain ou les
// documents du dépôt la mentionnent : elle ajoute les types de retour qui disent, fiche par fiche, ce qu'elle reprend.
const NOUVELLE_VERSION = "";
const CATS = [["bug", "Bug"], ["evolution", "Évolution"], ["question", "Question"],
	...(NOUVELLE_VERSION ? [["reprendre", "À reprendre dans la nouvelle version"], ["revoir", "À revoir dans la nouvelle version"], ["pas-repris", "Pas dans la nouvelle version"]] : [])];

const out = process.argv.find(a => a.startsWith("--out="))?.slice(6);
if (!out || path.resolve(out).startsWith(root + path.sep)) { console.error("--out=<chemin hors dépôt> obligatoire"); process.exit(2); }
const lire = rel => fs.readFileSync(path.join(root, rel), "utf8");
const git = (...a) => { try { return execFileSync("git", a, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
const ancre = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "x";
const xml = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
const sansEsperluette = s => s.replace(/&(?=\S)/g, "");   // « &Fichier » : raccourci clavier Qt
const plafond = (l, n) => l.length > n ? [...l.slice(0, n), `… et ${l.length - n} autres`] : l;
const champ = (libelle, v) => (Array.isArray(v) ? v.length : v !== undefined && v !== "") ? [[libelle, v]] : [];
// Commentaires et contenu des chaînes remplacés par des espaces (mêmes positions que le texte d'origine).
const nu = src => src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/g,
	m => m[0] === "/" ? m.replace(/[^\n]/g, " ") : m[0] + m.slice(1, -1).replace(/[^\n]/g, " ") + m.at(-1));
const sansBlocs = s => { let p; do { p = s; s = s.replace(/\{[^{}]*\}/g, ";"); } while (s !== p); return s; };
// Coupe « public A, private B<C, D> » aux virgules de premier niveau.
const coupe = s => { const r = []; let n = 0, cur = ""; for (const c of s) { if (c === "<" || c === "(") n++; if (c === ">" || c === ")") n--; if (c === "," && !n) { r.push(cur); cur = ""; } else cur += c; } r.push(cur); return r.map(x => x.trim()).filter(Boolean); };

// --- Sous-modules (.gitmodules) : chemin, nom du dépôt (jamais son adresse), commit fixé lu localement.
const sousModules = [];
if (fs.existsSync(path.join(root, ".gitmodules"))) {
	let cur;
	for (const l of lire(".gitmodules").split(/\r?\n/)) {
		let m;
		if ((m = l.match(/^\s*\[submodule\s+"(.+)"\]/))) sousModules.push(cur = { nom: m[1] });
		else if (cur && (m = l.match(/^\s*(path|url|branch)\s*=\s*(.+?)\s*$/))) cur[m[1]] = m[2];
	}
	for (const s of sousModules) {
		s.chemin = (s.path || s.nom).replace(/\\/g, "/").replace(/\/+$/, "");
		s.depot = (s.url || "").replace(/\/+$/, "").split(/[/:]/).pop().replace(/\.git$/, "");
		s.commit = (git("ls-tree", "HEAD", "--", s.chemin).match(/^160000 commit ([0-9a-f]{7,})/) || [])[1]?.slice(0, 12) || "";
	}
}
const fichiers = [];
const parcourir = rel => {
	for (const e of fs.readdirSync(path.join(root, rel || "."), { withFileTypes: true })) {
		const r = rel ? rel + "/" + e.name : e.name;
		if (e.isSymbolicLink() || IGNORER.test(r) || sousModules.some(s => r === s.chemin)) continue;
		if (e.isDirectory()) parcourir(r); else fichiers.push(r);
	}
};
parcourir("");
const de = re => fichiers.filter(f => re.test(f)).sort();

// --- Classes déclarées dans les en-têtes (hors tests).
const classes = [];
for (const f of de(/\.(h|hh|hpp|hxx)$/i)) {
	if (EST_TEST(f)) continue;
	const brut = lire(f), src = nu(brut);
	const cpp = fichiers.find(x => x.replace(/\.[^.]+$/, "") === f.replace(/\.[^.]+$/, "") && /\.(cpp|cc|cxx)$/i.test(x));
	const lignes = brut.split("\n").length + (cpp ? lire(cpp).split("\n").length : 0);
	for (const m of src.matchAll(/(?<!\benum\s+)\b(class|struct)\s+(?:[A-Z_][A-Z0-9_]*\s+)?([A-Za-z_]\w*)\s*(?:final\s*)?(?::\s*([^{;]+?))?\s*\{/g)) {
		// Corps : jusqu'à l'accolade fermante correspondante.
		let i = m.index + m[0].length, n = 1; while (i < src.length && n) { if (src[i] === "{") n++; else if (src[i] === "}") n--; i++; }
		const corps = sansBlocs(src.slice(m.index + m[0].length, i - 1));
		if (m[1] === "struct" && !/\bQ_(OBJECT|GADGET)\b/.test(corps) && !m[3]) continue;   // simple struct de données
		const sections = { signaux: [], slots: [], props: [] };
		let cible = null;
		for (const t of corps.split(/((?:\b(?:public|protected|private)\s+)?\b(?:signals|Q_SIGNALS|slots|Q_SLOTS)\s*:|\b(?:public|protected|private)\s*:)/)) {
			if (/:\s*$/.test(t) && /\b(signals|Q_SIGNALS|slots|Q_SLOTS|public|protected|private)\s*:$/.test(t.trim())) { cible = /signals|Q_SIGNALS/.test(t) ? "signaux" : /slots|Q_SLOTS/.test(t) ? "slots" : null; continue; }
			if (cible) for (const d of t.matchAll(/~?\b([A-Za-z_]\w*)\s*\(/g)) if (!/^(Q_[A-Z_]+|operator|return|if|for|while|switch)$/.test(d[1]) && d[1] !== m[2] && !d[0].startsWith("~")) sections[cible].push(d[1]);
		}
		for (const p of corps.matchAll(/\bQ_PROPERTY\s*\(\s*[\w:<>,\s*]+?\s+\*?(\w+)\s+(?:READ|MEMBER)\b/g)) sections.props.push(p[1]);
		let resume = "";
		if (RESUMES) {
			const avant = brut.slice(Math.max(0, m.index - 2000), m.index).match(/(\/\*\*[\s\S]*?\*\/|(?:[ \t]*\/\/\/[^\n]*\n)+)\s*(?:template\s*<[^>]*>\s*)?$/);
			if (avant) resume = avant[1].replace(/^\s*\/\*\*|\*\/\s*$/g, "").replace(/^\s*(\/\/\/|\*)\s?/gm, "").replace(/[@\\]class\s+\w+/g, "").replace(/[@\\]brief\b/g, "").replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s/)[0].slice(0, 200);
		}
		classes.push({ nom: m[2], fichier: f, cpp, lignes, bases: m[3] ? coupe(m[3]).map(b => b.replace(/\b(public|protected|private|virtual)\b/g, "").trim()) : [],
			qobject: /\bQ_OBJECT\b/.test(corps), ...sections, resume, module: MODULE(f) });
	}
}
// Ids : le nom de la classe ; un nom pris deux fois (ou deux ancres égales) reçoit son fichier.
const vus = new Map(); for (const c of classes) vus.set(ancre(c.nom), (vus.get(ancre(c.nom)) || 0) + 1);
for (const c of classes) c.id = vus.get(ancre(c.nom)) > 1 ? `${c.nom}@${c.fichier}` : c.nom;
const parNom = new Map(classes.map(c => [c.nom, c]));
const parFichier = f => { const b = f.replace(/\.[^.]+$/, ""); return classes.filter(c => c.fichier.replace(/\.[^.]+$/, "") === b); };
const groupe = classes.length > FICHES_MAX;
const lienClasse = c => groupe ? [`${c.nom} (module ${c.module})`, `#classes--module:${c.module}`] : [c.nom, `#classes--${c.id}`];

// --- Écrans : formulaires Qt Designer (.ui) et fichiers QML ; leurs actions donnent l'onglet Fonctions.
const ecrans = [], fonctions = [];
for (const f of de(/\.ui$/i)) {
	const t = lire(f), forme = (t.match(/<class>\s*(\w+)\s*<\/class>/) || [])[1] || path.basename(f, ".ui");
	const morceaux = t.split(/<widget\s/).slice(1).map(x => ({ classe: (x.match(/^class="(\w+)"/) || [])[1], nom: (x.match(/name="(\w+)"/) || [])[1], x }));
	const texte = (x, p) => { const r = x.match(new RegExp(`<property name="${p}">\\s*<string[^>]*>([^<]*)</string>`)); return r ? sansEsperluette(xml(r[1])).trim() : ""; };
	const racine = morceaux[0] || {};
	const types = {}; for (const w of morceaux) types[w.classe] = (types[w.classe] || 0) + 1;
	const boutons = morceaux.filter(w => /^Q(Push|Tool|Command)Button$/.test(w.classe)).map(w => texte(w.x, "text")).filter(Boolean);
	const textes = [...new Set(morceaux.filter(w => /^Q(Label|CheckBox|RadioButton)$/.test(w.classe)).map(w => texte(w.x, "text"))
		.concat(morceaux.filter(w => w.classe === "QGroupBox").map(w => texte(w.x, "title")), [...t.matchAll(/<attribute name="title">\s*<string[^>]*>([^<]*)<\/string>/g)].map(r => sansEsperluette(xml(r[1])).trim()))
		.filter(s => s && !/^<|^\s*$/.test(s)))];
	const menus = {}; for (const w of morceaux.filter(w => w.classe === "QMenu")) for (const a of w.x.matchAll(/<addaction name="(\w+)"/g)) menus[a[1]] ??= texte(w.x, "title");
	const actions = [...t.matchAll(/<action name="(\w+)">([\s\S]*?)<\/action>/g)].map(a => ({ nom: a[1], texte: texte(a[2], "text"), raccourci: texte(a[2], "shortcut"), info: texte(a[2], "toolTip") || texte(a[2], "statusTip") }));
	const porteuses = [...new Set(de(/\.(h|hh|hpp|hxx|cpp|cc|cxx)$/i).filter(x => new RegExp(`\\bUi::${forme}\\b`).test(lire(x))).flatMap(parFichier))];
	ecrans.push({ id: forme, nom: texte(racine.x || "", "windowTitle") || forme, fichier: f, type: racine.classe || "", boutons, textes, porteuses, actions: actions.filter(a => a.texte),
		widgets: Object.entries(types).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ×${v}`) });
	for (const a of actions.filter(a => a.texte)) fonctions.push({ id: `${forme}.${a.nom}`, nom: a.texte, ecran: forme, menu: menus[a.nom] || "", raccourci: a.raccourci, info: a.info });
}
for (const f of de(/\.qml$/i)) {
	const t = nu(lire(f)), brut = lire(f);
	if (EST_TEST(f) || /\bTestCase\s*\{/.test(brut)) continue;
	const type = (t.match(/^\s*([A-Z]\w*(?:\.\w+)*)\s*\{/m) || [])[1] || "";
	const textes = [...new Set([...brut.matchAll(/qsTr\(\s*"((?:\\.|[^"\\])*)"/g)].map(r => r[1]))];
	ecrans.push({ id: f, nom: path.basename(f, ".qml"), fichier: f, type, boutons: [], textes, porteuses: [], actions: [], widgets: [], qml: true });
}
// Captures, si un script les a prises (ecrans.json du dossier de travail, ou les PNG de ecrans-ui/ : un par formulaire).
const travail = path.dirname(path.resolve(out));
const captures = fs.existsSync(path.join(travail, "ecrans.json")) ? JSON.parse(fs.readFileSync(path.join(travail, "ecrans.json"), "utf8")) : {};
for (const e of ecrans) {
	const png = path.join(travail, "ecrans-ui", e.id + ".png");
	if (!captures[e.id] && fs.existsSync(png)) captures[e.id] = { image: "data:image/png;base64," + fs.readFileSync(png).toString("base64") };
}

// --- Tests : QTest (classe de QTEST_MAIN, ses slots privés), GoogleTest (TEST, TEST_F, TEST_P), Catch2 et doctest (TEST_CASE).
const suites = new Map();
const suite = (id, cadre, f) => { if (!suites.has(id)) suites.set(id, { id, cadre, fichier: f, fichiers: new Set(), cas: [], visees: new Set() }); const s = suites.get(id); s.fichiers.add(f); return s; };
const cibles = new Set(classes.map(c => c.nom));
for (const f of de(/\.(cpp|cc|cxx|h|hpp)$/i)) {
	const brut = lire(f), src = nu(brut);
	if (!/\b(QTEST_(APPLESS_|GUILESS_)?MAIN|TEST(_F|_P)?|TEST_CASE|BOOST_\w*TEST_CASE\w*)\s*\(/.test(src)) continue;
	const trouvees = [];
	for (const m of src.matchAll(/\bQTEST_(?:APPLESS_|GUILESS_)?MAIN\s*\(\s*(\w+)\s*\)/g)) {
		const s = suite(m[1], "QTest", f); trouvees.push(s);
		const decl = [f, ...fichiers.filter(x => x.replace(/\.[^.]+$/, "") === f.replace(/\.[^.]+$/, "") && x !== f)].map(x => nu(lire(x))).join("\n");
		const d = decl.match(new RegExp(`\\bclass\\s+${m[1]}\\b[^{;]*\\{`));
		if (d) {
			let i = d.index + d[0].length, n = 1; while (i < decl.length && n) { if (decl[i] === "{") n++; else if (decl[i] === "}") n--; i++; }
			const corps = sansBlocs(decl.slice(d.index + d[0].length, i - 1));
			const pv = corps.match(/\bprivate\s+(?:slots|Q_SLOTS)\s*:([\s\S]*?)(?=\b(?:public|protected|private)\b[^:]*:|$)/g) || [];
			for (const p of pv) for (const c of p.replace(/^[^:]*:/, "").matchAll(/\b([A-Za-z_]\w*)\s*\(/g)) if (!/^(init|cleanup|initTestCase|cleanupTestCase)$|_data$/.test(c[1])) s.cas.push(c[1]);
		}
	}
	for (const m of src.matchAll(/\bTEST(?:_F|_P)?\s*\(\s*(\w+)\s*,\s*(\w+)\s*\)/g)) { const s = suite(m[1], "GoogleTest", f); s.cas.push(m[2]); trouvees.push(s); }
	for (const m of brut.matchAll(/\bTEST_CASE\s*\(\s*"((?:\\.|[^"\\])*)"/g)) { const s = suite(path.basename(f).replace(/\.[^.]+$/, ""), "Catch2 / doctest", f); s.cas.push(m[1]); trouvees.push(s); }
	// Boost.Test : la suite est le dernier BOOST_AUTO_TEST_SUITE ouvert avant le cas, sinon le fichier.
	const suitesBoost = [...src.matchAll(/\bBOOST_(?:AUTO|FIXTURE)_TEST_SUITE\s*\(\s*(\w+)/g)];
	for (const m of src.matchAll(/\bBOOST_(?:AUTO|FIXTURE|DATA)_TEST_CASE(?:_TEMPLATE)?\s*\(\s*(\w+)/g)) {
		const s = suite(suitesBoost.filter(x => x.index < m.index).at(-1)?.[1] || path.basename(f).replace(/\.[^.]+$/, ""), "Boost.Test", f); s.cas.push(m[1]); trouvees.push(s);
	}
	const mots = new Set(src.match(/\b[A-Za-z_]\w*\b/g));
	for (const s of new Set(trouvees)) for (const c of cibles) if (mots.has(c) && c !== s.id) s.visees.add(c);
}
// QTest lancé par un main à soi (QTest::qExec sur plusieurs objets, sans QTEST_MAIN) : toute classe QObject à slots
// privés d'un fichier qui inclut QtTest (ou de son en-tête) est une suite.
const avecQtTest = new Set(de(/\.(cpp|cc|cxx|h|hh|hpp)$/i).filter(f => /#\s*include\s*[<"](?:QtTest(?:\/QtTest)?|QTest|qtest\.h)[>"]/.test(lire(f))).map(f => f.replace(/\.[^.]+$/, "")));
for (const f of de(/\.(cpp|cc|cxx|h|hh|hpp)$/i).filter(f => avecQtTest.has(f.replace(/\.[^.]+$/, "")))) {
	const src = nu(lire(f));
	for (const d of src.matchAll(/\bclass\s+(\w+)\s*(?:final\s*)?:\s*public\s+QObject\s*\{/g)) {
		if (suites.has(d[1])) continue;
		let i = d.index + d[0].length, n = 1; while (i < src.length && n) { if (src[i] === "{") n++; else if (src[i] === "}") n--; i++; }
		const corps = sansBlocs(src.slice(d.index + d[0].length, i - 1));
		const cas = (corps.match(/\bprivate\s+(?:slots|Q_SLOTS)\s*:([\s\S]*?)(?=\b(?:public|protected|private)\b[^:]*:|$)/g) || [])
			.flatMap(p => [...p.replace(/^[^:]*:/, "").matchAll(/\b([A-Za-z_]\w*)\s*\(/g)].map(c => c[1])).filter(c => !/^(init|cleanup|initTestCase|cleanupTestCase)$|_data$/.test(c));
		if (!cas.length) continue;
		const s = suite(d[1], "QTest", f); s.cas.push(...cas);
		const mots = new Set(src.match(/\b[A-Za-z_]\w*\b/g)); for (const c of cibles) if (mots.has(c) && c !== s.id) s.visees.add(c);
	}
}
// Qt Quick Test (TestCase en QML), pytest et unittest, Squish (tst_*/test.py : un cas par dossier tst_).
for (const f of de(/\.qml$/i)) {
	const brut = lire(f); if (!/\bTestCase\s*\{/.test(brut)) continue;
	const s = suite((brut.match(/\bname\s*:\s*"([^"]+)"/) || [])[1] || path.basename(f, ".qml"), "Qt Quick Test", f);
	s.cas.push(...[...brut.matchAll(/\bfunction\s+(test_\w+)\s*\(/g)].map(m => m[1]));
}
for (const f of de(/\.py$/i)) {
	const brut = lire(f), squish = /(^|\/)tst_[^/]+\/test\.py$/.test(f);
	if (!squish && !(EST_TEST(f) || /(^|\/)test_[^/]*\.py$|_test\.py$/.test(f))) continue;
	const cas = squish ? [path.posix.basename(path.posix.dirname(f))] : [...brut.matchAll(/^\s*def\s+(test\w*)\s*\(/gm)].map(m => m[1]);
	if (!cas.length) continue;
	const s = suite(squish ? path.posix.dirname(path.posix.dirname(f)) : f.replace(/\.py$/, ""), squish ? "Squish (tests d'interface)" : /\bimport\s+unittest\b/.test(brut) ? "unittest" : "pytest", f);
	s.cas.push(...cas);
	if (squish) s.fichier = s.id;   // une suite Squish est un dossier : elle se range et se montre par lui
}
// Tests que la construction sait lancer : add_test, gtest_discover_tests (CMake), CONFIG += testcase (qmake).
const testsBuild = [];
for (const f of de(/(^|\/)CMakeLists\.txt$|\.cmake$/i)) {
	const t = lire(f).replace(/#[^\n]*/g, "");
	for (const m of t.matchAll(/\badd_test\s*\(\s*(?:NAME\s+)?([\w.-]+)/gi)) testsBuild.push({ nom: m[1], sorte: "CTest (add_test)", fichier: f });
	for (const m of t.matchAll(/\b(?:gtest_discover_tests|gtest_add_tests)\s*\(\s*(?:TARGET\s+)?([\w.-]+)/gi)) testsBuild.push({ nom: m[1], sorte: "GoogleTest (gtest_discover_tests)", fichier: f });
}
for (const f of de(/\.(pro|pri)$/i)) { const t = lire(f); if (/^\s*CONFIG\s*\+?=.*\btestcase\b/m.test(t)) testsBuild.push({ nom: (t.match(/^\s*TARGET\s*=\s*([\w.-]+)/m) || [])[1] || path.basename(f).replace(/\.[^.]+$/, ""), sorte: "qmake (CONFIG += testcase)", fichier: f }); }
// Fichiers rangés comme des tests où aucun cadre n'est reconnu : montrés, pour qu'aucun test ne disparaisse en silence.
const deSuites = new Set([...suites.values()].flatMap(s => [...s.fichiers]).map(x => x.replace(/\.[^.]+$/, "")));
// Un fichier du dossier d'une suite reconnue (le main.cpp d'un lanceur QTest, une aide) en fait partie.
const dossiersSuites = new Set([...deSuites].map(x => path.posix.dirname(x)));
const nonReconnus = fichiers.filter(x => EST_TEST(x) && /\.(c|cc|cpp|cxx|h|hh|hpp|py|qml|js)$/i.test(x) && !/(^|\/)(__init__|conftest)\.py$/.test(x)
	&& !deSuites.has(x.replace(/\.[^.]+$/, "")) && !dossiersSuites.has(path.posix.dirname(x)));
const couvre = new Map(); for (const s of suites.values()) for (const c of s.visees) couvre.set(c, [...(couvre.get(c) || []), s]);

// --- Dépendances : modules Qt, bibliothèques (CMake, qmake, vcpkg, Conan), cibles de construction.
const deps = new Map(), ciblesBuild = [];
// Nom d'un module Qt : celui de CMake (« SerialPort ») plutôt que celui de qmake (« serialport »), sinon capitalisé.
const dep = (id, nom, sorte, f, version) => { const d = deps.get(id) || { id, nom: nom.replace(/^Qt ([a-z])/, (_, c) => "Qt " + c.toUpperCase()), sorte, fichiers: new Set(), version: "" };
	if (/^Qt [A-Z]\w*[A-Z]/.test(nom)) d.nom = nom; d.fichiers.add(f); if (version) d.version = version; deps.set(id, d); };
for (const f of de(/(^|\/)CMakeLists\.txt$|\.cmake$/i)) {
	const t = lire(f).replace(/#[^\n]*/g, "");
	for (const m of t.matchAll(/find_package\s*\(\s*(Qt[56]?)\b([^)]*)\)/gi)) for (const c of (m[2].match(/\b(?:COMPONENTS|REQUIRED)\b([\s\S]*)/i)?.[1] || "").split(/\s+/)) if (/^[A-Z]\w+$/.test(c) && !/^(REQUIRED|COMPONENTS|OPTIONAL_COMPONENTS|CONFIG|QUIET)$/.test(c)) dep("qt:" + c.toLowerCase(), "Qt " + c, "Module Qt", f);
	for (const m of t.matchAll(/\bQt[56]?::(\w+)/g)) dep("qt:" + m[1].toLowerCase(), "Qt " + m[1], "Module Qt", f);
	for (const m of t.matchAll(/find_package\s*\(\s*([A-Za-z][\w.+-]*)(?:\s+(\d[\w.]*))?/gi)) if (!/^Qt[56]?$/i.test(m[1])) dep("lib:" + m[1].toLowerCase(), m[1], "Bibliothèque", f, m[2]);
	for (const m of t.matchAll(/pkg_check_modules\s*\(\s*\w+\s+(?:REQUIRED\s+|IMPORTED_TARGET\s+|QUIET\s+)*([^)]*)\)/gi)) for (const p of m[1].split(/\s+/).filter(x => /^[a-z]/i.test(x))) dep("lib:" + p.split(/[<>=]/)[0].toLowerCase(), p.split(/[<>=]/)[0], "Bibliothèque", f);
	for (const m of t.matchAll(/\b(add_executable|add_library|qt_add_executable|qt_add_library)\s*\(\s*([A-Za-z][\w.-]*)/gi)) ciblesBuild.push({ nom: m[2], type: /executable/i.test(m[1]) ? "Exécutable" : "Bibliothèque", fichier: f });
}
for (const f of de(/\.(pro|pri)$/i)) {
	const t = lire(f).replace(/#[^\n]*/g, "").replace(/\\\r?\n/g, " ");
	for (const m of t.matchAll(/(?:^|:)\s*QT\s*\+?=\s*(.+)$/gm)) for (const c of m[1].trim().split(/\s+/)) if (/^[a-z][\w-]*$/i.test(c)) dep("qt:" + c.toLowerCase(), "Qt " + c, "Module Qt", f);
	for (const m of t.matchAll(/^\s*LIBS\s*\+?=\s*(.+)$/gm)) for (const l of m[1].matchAll(/(?:^|\s)-l([\w.+-]+)/g)) dep("lib:" + l[1].toLowerCase(), l[1], "Bibliothèque", f);
	const tpl = (t.match(/^\s*TEMPLATE\s*=\s*(\w+)/m) || [])[1] || "app";
	if (tpl !== "subdirs") ciblesBuild.push({ nom: (t.match(/^\s*TARGET\s*=\s*([\w.-]+)/m) || [])[1] || path.basename(f).replace(/\.[^.]+$/, ""), type: tpl === "lib" ? "Bibliothèque" : "Exécutable", fichier: f });
}
for (const f of de(/(^|\/)vcpkg\.json$/)) for (const d of JSON.parse(lire(f)).dependencies || []) { const n = typeof d === "string" ? d : d.name; dep("lib:" + n.toLowerCase(), n, "Bibliothèque (vcpkg)", f, typeof d === "object" ? d["version>="] : ""); }
for (const f of de(/(^|\/)conanfile\.txt$/)) { const r = lire(f).match(/\[requires\]([^[]*)/); for (const l of (r?.[1] || "").split(/\r?\n/).map(s => s.trim()).filter(Boolean)) { const [n, v] = l.split("/"); dep("lib:" + n.toLowerCase(), n, "Bibliothèque (Conan)", f, (v || "").split("@")[0]); } }

// --- Configuration : fichiers de configuration, réglages QSettings, options de la ligne de commande, variables
// d'environnement, options de construction, constantes, variables globales. Lu par motifs, sans compiler.
const NOM_SECRET = /pass(?:word|wd)?|pwd|secret|token|api_?key|private_?key|credential|auth/i;
const ADRESSE = /\b\d{1,3}(?:\.\d{1,3}){3}\b|\b[a-z][a-z0-9+.-]*:\/\/|[\w.+-]+@[\w-]+\.[\w.-]+|\b[\w-]+(?:\.[\w-]+)*\.(?:com|fr|net|org|eu|io|local|lan|intra|internal|corp|mil|gouv|gov)\b/i;
const valeur = (nom, v) => { if (!VALEURS) return "—"; v = String(v ?? "").replace(/\s+/g, " ").trim(); if (!v) return "—"; if (NOM_SECRET.test(nom) || ADRESSE.test(v)) return "(masqué)"; return v.length > 80 ? v.slice(0, 77) + "…" : v; };
const sources = de(/\.(cpp|cc|cxx|c|h|hh|hpp|hxx)$/i).filter(x => !EST_TEST(x) && !deSuites.has(x.replace(/\.[^.]+$/, "")));
// Fichiers de configuration du dépôt (ini, conf, cfg, toml, properties, yaml ; json et xml dont le nom parle de configuration).
const CONF = /\.(ini|conf|cfg|toml|properties|ya?ml)$|(^|\/)[^/]*(conf|config|settings|param|reglage)[^/]*\.(json|xml)$|(^|\/)(conf|config|configs|configuration|settings|etc|params|parametres|reglages)\/(?:[^/]+\/)*[^/]+\.(json|xml)$/i;
const PAS_CONF = /(^|\/)(vcpkg|package(-lock)?|tsconfig|jsconfig|composer|compile_commands|CMakePresets|CMakeUserPresets)\.json$|\.(ui|qrc|ts)$/i;
const fichiersConf = [];
for (const fc of fichiers.filter(x => CONF.test(x) && !PAS_CONF.test(x) && !EST_TEST(x))) {
	const t = lire(fc); if (t.length > 1000000) continue;
	const lignes = [], ajoute = (k, v) => { if (k && lignes.length < 300) lignes.push([k, valeur(k, v)]); };
	if (/\.json$/i.test(fc)) {
		let j; try { j = JSON.parse(t); } catch { continue; }
		const aplatir = (o, p, prof) => { for (const [k, v] of Object.entries(o)) { const c = p ? p + "." + k : k; if (v && typeof v === "object" && prof < 4) aplatir(v, c, prof + 1); else ajoute(c, typeof v === "object" ? JSON.stringify(v) : v); } };
		if (j && typeof j === "object") aplatir(j, "", 0);
	} else if (/\.xml$/i.test(fc)) {
		const pile = [];
		for (const m of t.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<(\/?)([\w:.-]+)([^>]*?)(\/?)>([^<]*)/g)) {
			if (m[1]) { pile.pop(); continue; }
			const c = [...pile, m[2]].join("/");
			for (const a of m[3].matchAll(/([\w:.-]+)\s*=\s*"([^"]*)"/g)) ajoute(c + "@" + a[1], xml(a[2]));
			if (!m[4]) { pile.push(m[2]); if (m[5].trim()) ajoute(c, xml(m[5])); }
		}
	} else if (/\.ya?ml$/i.test(fc)) {
		const pile = [];
		for (const l of t.split(/\r?\n/)) {
			const m = l.match(/^(\s*)(?:-\s+)?([\w.-]+)\s*:\s*(.*?)\s*$/); if (!m || /^\s*#/.test(l)) continue;
			while (pile.length && pile.at(-1).ind >= m[1].length) pile.pop();
			if (m[3] === "" || m[3] === "|" || m[3] === ">") pile.push({ ind: m[1].length, k: m[2] });
			else ajoute([...pile.map(x => x.k), m[2]].join("."), m[3].replace(/\s+#.*$/, "").replace(/^["']|["']$/g, ""));
		}
	} else {
		let sec = "";
		for (const l of t.split(/\r?\n/)) {
			const s = l.match(/^\s*\[([^\]]+)\]\s*$/); if (s) { sec = s[1]; continue; }
			const m = l.match(/^\s*([^#;=:\s][^=:]*?)\s*[=:]\s*(.*?)\s*$/); if (m) ajoute((sec ? sec + "/" : "") + m[1], m[2].replace(/^["']|["']$/g, ""));
		}
	}
	if (lignes.length) fichiersConf.push({ f: fc, lignes });
}
// Réglages QSettings : clés lues (value, avec la valeur par défaut écrite dans le code) ou écrites (setValue).
const reglages = new Map();
const CLE = String.raw`\s*(?:QStringLiteral\s*\(|QLatin1String\s*\(|QString\s*\()?\s*"([^"]+)"\s*\)?`;
const RECEVEUR = String.raw`(?:\b\w*(?:[sS]ettings|[cC]onfig|[rR]eglages|[pP]refs?)\w*|\bQSettings\s*\([^()]*\))\s*(?:\.|->)\s*`;
for (const fs_ of sources) {
	const brut = lire(fs_); if (!/\bQSettings\b/.test(brut)) continue;
	const r = k => { if (!reglages.has(k)) reglages.set(k, { defaut: "", lu: new Set(), ecrit: new Set() }); return reglages.get(k); };
	for (const m of brut.matchAll(new RegExp(RECEVEUR + String.raw`value\(` + CLE + String.raw`(?:\s*,\s*([^()]*?(?:\([^()]*\))?[^()]*?))?\)`, "g"))) { const x = r(m[1]); x.lu.add(fs_); if (m[2] && !x.defaut) x.defaut = m[2]; }
	for (const m of brut.matchAll(new RegExp(RECEVEUR + String.raw`setValue\(` + CLE, "g"))) r(m[1]).ecrit.add(fs_);
}
// Variables d'environnement (noms seulement) et options de la ligne de commande.
const env = new Map(), options = [];
for (const fe of [...sources, ...de(/\.py$/i).filter(x => !EST_TEST(x))]) {
	const brut = lire(fe);
	for (const m of brut.matchAll(/\b(?:qgetenv|getenv|_wgetenv|qputenv|setenv|qEnvironmentVariable(?:IsSet|IsEmpty|IntValue)?)\s*\(\s*(?:QStringLiteral\s*\()?\s*"([A-Za-z_]\w*)"|\bos\.(?:environ(?:\.get)?\s*[[(]|getenv\s*\()\s*["']([A-Za-z_]\w*)["']/g)) { const n = m[1] || m[2]; env.set(n, (env.get(n) || new Set()).add(fe)); }
	for (const m of brut.matchAll(/\bQCommandLineOption\s*(?:\w+\s*)?[({]\s*(?:QStringList\s*)?(?:\(\s*)?\{?\s*((?:QStringLiteral\s*\(\s*)?"[^"]*"\s*\)?\s*(?:,\s*(?:QStringLiteral\s*\(\s*)?"[^"]*"\s*\)?\s*)*)\}?\s*\)?\s*(?:,\s*(?:[\w:]*translate\s*\(\s*"[^"]*"\s*,\s*|tr\s*\(\s*|QStringLiteral\s*\(\s*)?"([^"]*)")?/g))
		options.push({ noms: [...m[1].matchAll(/"([^"]*)"/g)].map(x => (x[1].length > 1 ? "--" : "-") + x[1]).join(", "), description: m[2] || "", fichier: fe });
	for (const m of brut.matchAll(/\badd_argument\s*\(\s*((?:["'][^"']+["']\s*,\s*)*["'][^"']+["'])(?:[^)]*?\bhelp\s*=\s*["']([^"']*)["'])?/g))
		options.push({ noms: [...m[1].matchAll(/["']([^"']+)["']/g)].map(x => x[1]).join(", "), description: m[2] || "", fichier: fe });
}
// Options de construction : option() et set(… CACHE …) de CMake, définitions (-D, DEFINES), CONFIG de qmake.
const optionsBuild = [];
for (const fb of de(/(^|\/)CMakeLists\.txt$|\.cmake$/i)) {
	const t = lire(fb).replace(/#[^\n]*/g, "");
	for (const m of t.matchAll(/\boption\s*\(\s*(\w+)\s+"([^"]*)"\s*([^)\s]*)\s*\)/gi)) optionsBuild.push({ f: fb, nom: m[1], v: m[3] || "OFF", sorte: "option CMake", info: m[2] });
	for (const m of t.matchAll(/\bset\s*\(\s*(\w+)\s+([^)]*?)\s+CACHE\s+\w+\s+"([^"]*)"/gi)) optionsBuild.push({ f: fb, nom: m[1], v: m[2].replace(/^"|"$/g, ""), sorte: "variable de cache CMake", info: m[3] });
	for (const m of t.matchAll(/\b(?:add_compile_definitions|add_definitions|target_compile_definitions)\s*\(([^)]*)\)/gi))
		for (const d of m[1].split(/\s+/).filter(x => x && !/^(PUBLIC|PRIVATE|INTERFACE)$/.test(x) && !/^\$/.test(x)).slice(/^target/i.test(m[0]) ? 1 : 0)) { const [n, ...v] = d.replace(/^-D/, "").split("="); if (/^[A-Za-z_]\w*$/.test(n)) optionsBuild.push({ f: fb, nom: n, v: v.join("="), sorte: "définition (CMake)", info: "" }); }
}
for (const fb of de(/\.(pro|pri)$/i)) {
	const t = lire(fb).replace(/#[^\n]*/g, "").replace(/\\\r?\n/g, " ");
	for (const m of t.matchAll(/^\s*DEFINES\s*\+?=\s*(.+)$/gm)) for (const d of m[1].trim().split(/\s+/)) { const [n, ...v] = d.split("="); if (/^[A-Za-z_]\w*$/.test(n)) optionsBuild.push({ f: fb, nom: n, v: v.join("="), sorte: "définition (qmake)", info: "" }); }
	for (const m of t.matchAll(/^\s*CONFIG\s*\+?=\s*(.+)$/gm)) for (const c of m[1].trim().split(/\s+/)) if (/^[\w+-]+$/.test(c)) optionsBuild.push({ f: fb, nom: c, v: "", sorte: "CONFIG (qmake)", info: "" });
}
// Constantes et variables globales : déclarations hors des fonctions (portée d'un espace de noms, ou membres static
// d'une classe), puis #define. Les directives du préprocesseur et le contenu des chaînes sont neutralisés pour le
// découpage ; les valeurs se relisent dans le texte d'origine, aux mêmes positions.
function declarations(brut) {
	const src = nu(brut).replace(/^[ \t]*#[^\n]*(?:\\\n[^\n]*)*/gm, m => m.replace(/[^\n]/g, " "));
	const res = [], pile = [];
	let debut = 0;
	for (let i = 0; i < src.length; i++) {
		const c = src[i];
		if (c === "{") {
			const h = src.slice(debut, i);
			const sorte = /\bnamespace\b[^;{}]*$|\bextern\s+"\s*"\s*$/.test(h) ? "ns"
				: /\b(class|struct|union|enum)\b[^;{}()=]*$/.test(h) ? "classe"
				: /(=|\b[A-Za-z_]\w*|\])\s*$/.test(h) && !/\)\s*(?:const|override|final|noexcept|volatile|&|->\s*[\w:<>,*& ]+|\s)*$/.test(h) ? "init" : "bloc";
			pile.push(sorte);
			if (sorte === "ns" || sorte === "classe") debut = i + 1;
		} else if (c === "}") {
			const s = pile.pop();
			if (s !== "init") debut = i + 1;
		} else if (c === ";") {
			const portee = pile.every(s => s === "ns") ? "ns" : pile.at(-1) === "classe" && pile.slice(0, -1).every(s => s === "ns") ? "classe" : "";
			if (portee) res.push({ texte: src.slice(debut, i), brut: brut.slice(debut, i), portee });
			if (!pile.some(s => s === "init" || s === "bloc")) debut = i + 1;
		}
	}
	return res;
}
const DECL = /^((?:(?:static|extern|inline|thread_local|constexpr|constinit|const|volatile|mutable)\s+)*)((?:(?:unsigned|signed|long|short|const|volatile)\s+)*[A-Za-z_][\w:]*(?:\s*<[^;=]*>)?(?:\s*(?:\bconst\b|\*|&))*)\s*(\*\s*|&\s*|\s)([A-Za-z_]\w*)\s*(\[[^\]]*\])?\s*(=[\s\S]*|\{[\s\S]*\})?$/;
const constantes = new Map(), globales = new Map();   // fichier -> [[nom, type, valeur, portée]]
const range = (m, fd, l) => { if (!m.has(fd)) m.set(fd, []); m.get(fd).push(l); };
for (const fd of sources) {
	const brut = lire(fd);
	for (const d of declarations(brut)) {
		const lead = d.texte.match(/^\s*(?:(?:public|private|protected|signals|slots|Q_SIGNALS|Q_SLOTS)\s*:\s*|Q_OBJECT\b\s*|Q_GADGET\b\s*|[A-Z_][A-Z0-9_]*\s*\([^()]*\)\s*)*/)[0].length;
		const t = d.texte.slice(lead), b = d.brut.slice(lead);
		const tn = t.replace(/\s+/g, " ").trim();
		if (!tn || /^(typedef|using|friend|template|return|static_assert|namespace|class|struct|enum|union|operator|Q_[A-Z_]+)\b/.test(tn)) continue;
		const egal = t.search(/=|\{/), tete = egal < 0 ? t : t.slice(0, egal);
		if (/[()]/.test(tete) || /\boperator\b/.test(tete)) continue;   // fonction, ou déclarateur trop compliqué
		const m = tn.match(DECL); if (!m || /^(return|delete|new|goto|case|else|public|private|protected)$/.test(m[2]) || m[4] === "main") continue;
		const mots = m[1] + " " + m[2];
		const statique = /\bstatic\b/.test(mots), constante = /\b(const|constexpr)\b/.test(mots);
		if (d.portee === "classe" && !statique) continue;   // membre d'instance : pas de la configuration
		const v = egal < 0 ? "" : b.slice(egal).replace(/^\s*=\s*/, "").replace(/^\s*\{([\s\S]*)\}\s*$/, "$1");
		const type = ((m[1] + m[2]).replace(/\s+/g, " ").trim() + (m[3].trim() ? " " + m[3].trim() : "") + (m[5] || ""));
		if (constante) range(constantes, fd, [m[4], type, valeur(m[4], v)]);
		else range(globales, fd, [m[4], type, valeur(m[4], v), d.portee === "classe" ? "membre static d'une classe" : /\bextern\b/.test(mots) ? "déclarée (extern)" : statique ? "ce fichier (static)" : "tout le programme"]);
	}
	for (const m of brut.matchAll(/\bQ_GLOBAL_STATIC\s*\(\s*([^,]+?)\s*,\s*(\w+)/g)) range(globales, fd, [m[2], m[1].trim(), "—", "tout le programme (Q_GLOBAL_STATIC)"]);
	for (const m of brut.replace(/\\\r?\n/g, " ").matchAll(/^[ \t]*#[ \t]*define[ \t]+([A-Za-z_]\w*)(?!\()[ \t]+([^\r\n]*?)[ \t]*(?:\/\/[^\r\n]*)?$/gm))
		if (!/_H(?:PP|XX)?_*$|_INCLUDED$/.test(m[1]) && m[2].trim()) range(constantes, fd, [m[1], "#define", valeur(m[1], m[2].replace(/\/\*.*?\*\/\s*$/, ""))]);
}

// --- data.json
const ficheClasse = c => ({ id: c.id, kind: "classe", name: c.nom, subtitle: c.fichier,
	badges: [...(c.qobject ? ["Q_OBJECT"] : []), ...(couvre.has(c.nom) ? [{ text: "testée", tone: "good" }] : [])],
	fields: [...champ("Hérite de", c.bases), ["Lignes (en-tête + source)", c.lignes], ["Signaux", c.signaux.length], ["Slots", c.slots.length], ...champ("Propriétés", c.props)],
	text: [c.resume, c.signaux.length ? "Signaux : " + plafond(c.signaux, 30).join(", ") : "", c.slots.length ? "Slots : " + plafond(c.slots, 30).join(", ") : ""].filter(Boolean).join("\n\n") || undefined,
	links: [...ecrans.filter(e => e.porteuses.includes(c)).map(e => ["Écran : " + e.nom, "#ecrans--" + e.id]), ...(couvre.get(c.nom) || []).map(s => ["Tests : " + s.id, "#tests--" + s.id]),
		...c.bases.map(b => parNom.get(b.replace(/<.*$/, ""))).filter(Boolean).map(b => ["Hérite de " + b.nom, "#classes--" + b.id])] });
const modules = [...new Set(classes.map(c => c.module))].sort();
const sansVide = o => { for (const k of Object.keys(o)) if (o[k] === undefined || (Array.isArray(o[k]) && !o[k].length)) delete o[k]; return o; };
const tabs = [];
if (ecrans.length) tabs.push({ id: "ecrans", label: "Écrans", galerie: true, intro: "Une fiche par fenêtre ou dialogue (.ui) et par fichier QML. Clique sur une capture pour l'agrandir, passer d'un écran à l'autre et poser un retour à l'endroit voulu ; le fichier, les boutons et les textes sont sous « Détails ».",
	sections: [{ id: "formulaires", title: "Formulaires (.ui)", e: ecrans.filter(e => !e.qml) }, { id: "qml", title: "QML", e: ecrans.filter(e => e.qml) }].filter(s => s.e.length).map(s => ({ id: s.id, title: s.title,
		items: s.e.map(e => sansVide({ id: e.id, kind: "ecran", name: e.nom, subtitle: e.fichier, ...(captures[e.id] || {}),
			fields: [...champ("Type", e.type), ...champ("Boutons", plafond(e.boutons, 20)), ...champ("Composants", e.widgets)],
			list: plafond(e.textes, 40), links: [...e.porteuses.map(lienClasse), ...e.actions.map(a => ["Fonction : " + a.texte, "#fonctions--" + `${e.id}.${a.nom}`])] })) })) });
if (fonctions.length) tabs.push({ id: "fonctions", label: "Fonctions", intro: "Ce que l'utilisateur peut déclencher : les actions des menus et barres d'outils, lues dans les .ui.",
	sections: [...new Set(fonctions.map(f => f.ecran))].map(e => ({ id: ancre(e), title: ecrans.find(x => x.id === e).nom,
		items: fonctions.filter(f => f.ecran === e).map(f => sansVide({ id: f.id, kind: "fonction", name: f.nom, fields: [...champ("Menu", f.menu), ...champ("Raccourci", f.raccourci)], text: f.info || undefined, links: [["Écran : " + ecrans.find(x => x.id === e).nom, "#ecrans--" + e]] })) })) });
if (classes.length) tabs.push({ id: "classes", label: "Classes", columns: groupe ? ["Classes", "Lignes"] : ["Hérite de", "Lignes (en-tête + source)", "Signaux", "Slots"],
	intro: `${classes.length} classes lues dans les en-têtes, rangées par module (dossier). Code généré, tests et code tiers exclus.`,
	sections: modules.map(mod => ({ id: ancre(mod), title: mod, items: groupe
		? [sansVide({ id: "module:" + mod, kind: "module", name: mod, fields: [["Classes", classes.filter(c => c.module === mod).length], ["Lignes", classes.filter(c => c.module === mod).reduce((t, c) => t + c.lignes, 0)]],
			table: { head: ["Classe", "Hérite de", "Lignes", "Signaux", "Slots"], rows: classes.filter(c => c.module === mod).map(c => [c.nom, c.bases.join(", ") || "—", c.lignes, c.signaux.length, c.slots.length]) }, wide: true })]
		: classes.filter(c => c.module === mod).map(c => sansVide(ficheClasse(c))) })) });
const sectionsTests = [...new Set([...suites.values()].map(s => path.posix.dirname(s.fichier)))].sort().map(d => ({ id: ancre(d), title: d === "." ? "racine" : d,
		items: [...suites.values()].filter(s => path.posix.dirname(s.fichier) === d).map(s => sansVide({ id: s.id, kind: "test", name: s.id, subtitle: s.fichier,
			fields: [["Cadre", s.cadre], ["Cas", s.cas.length]], list: plafond(s.cas, 60), links: [...s.visees].map(c => lienClasse(parNom.get(c))) })) }));
if (testsBuild.length) sectionsTests.push({ id: "construction", title: "Déclarés dans la construction", intro: "Tests que CMake (add_test, gtest_discover_tests) ou qmake (CONFIG += testcase) sait lancer.",
	items: testsBuild.filter((x, i, l) => l.findIndex(y => ancre(y.nom) === ancre(x.nom)) === i).map(x => ({ id: "construction:" + x.nom, kind: "test", name: x.nom, fields: [["Déclaré par", x.sorte], ["Fichier", x.fichier]] })) });
if (nonReconnus.length) sectionsTests.push({ id: "sans-cadre", title: "Fichiers de test sans cadre reconnu", intro: "Rangés comme des tests (dossier ou nom de fichier), sans cadre que l'exporteur reconnaisse : à lire à la main, ou à apprendre à l'exporteur.",
	items: [...new Set(nonReconnus.map(x => path.posix.dirname(x)))].sort().map(d => ({ id: "fichiers:" + d, kind: "test", name: d === "." ? "racine" : d, fields: [["Fichiers", nonReconnus.filter(x => path.posix.dirname(x) === d).length]], list: plafond(nonReconnus.filter(x => path.posix.dirname(x) === d).map(x => path.posix.basename(x)), 60) })) });
if (!sectionsTests.length) sectionsTests.push({ id: "aucun", title: "Aucun test trouvé", items: [{ id: "aucun-test", kind: "test", name: "Aucun test trouvé dans ce dépôt",
	text: "Cherché : QTest (QTEST_MAIN, ou QTest::qExec avec QtTest inclus), GoogleTest, Catch2, doctest, Boost.Test, Qt Quick Test, pytest, unittest, Squish ; add_test et gtest_discover_tests (CMake), CONFIG += testcase (qmake) ; dossiers test, tests, unittests, autotests, et fichiers tst_*, test_*, *_test. Des tests ailleurs (autre dépôt, autre cadre) : le dire en retour sur cette fiche." }] });
tabs.push({ id: "tests", label: "Tests", intro: `${suites.size ? `${suites.size} suites de tests` : "Aucune suite reconnue"} : ce que le code promet aujourd'hui${NOUVELLE_VERSION ? ", et ce que la nouvelle version devra tenir là où elle reprend la fonction" : ""}. Lus dans le code, pas lancés.`, sections: sectionsTests });
// Onglet Configuration.
const parFichierConf = (m, head, id, badge) => [...m].sort((a, b) => a[0].localeCompare(b[0])).map(([fc, rows]) => ({ id: id + ":" + fc, kind: "config", name: fc, fields: [[head[0] === "Nom" ? "Entrées" : "Clés", rows.length]],
	...(badge ? { badges: [{ text: badge(rows), tone: "warn" }] } : {}), table: { head, rows: rows.slice(0, 300) }, wide: true }));
const groupes = new Map(); for (const [k, r] of reglages) { const g = k.includes("/") ? k.split("/")[0] : "(sans groupe)"; if (!groupes.has(g)) groupes.set(g, []); groupes.get(g).push([k, valeur(k, r.defaut), [...r.lu].join(", ") || "—", [...r.ecrit].join(", ") || "—"]); }
const sectionsConf = [
	{ id: "fichiers", title: "Fichiers de configuration", intro: "Fichiers du dépôt (ini, conf, cfg, toml, properties, yaml ; json et xml dont le nom parle de configuration), clé par clé.",
		items: fichiersConf.map(c => ({ id: "fichier:" + c.f, kind: "config", name: c.f, fields: [["Clés", c.lignes.length]], table: { head: ["Clé", "Valeur"], rows: c.lignes }, wide: true })) },
	{ id: "reglages", title: "Réglages de l'application (QSettings)", intro: "Clés lues ou écrites avec QSettings, rangées par groupe, avec la valeur par défaut écrite dans le code. Une clé posée sous beginGroup() apparaît sans son groupe.",
		items: [...groupes].sort((a, b) => a[0].localeCompare(b[0])).map(([g, rows]) => ({ id: "reglages:" + g, kind: "config", name: g, fields: [["Clés", rows.length]], table: { head: ["Clé", "Par défaut", "Lu dans", "Écrit dans"], rows }, wide: true })) },
	{ id: "ligne-de-commande", title: "Options de la ligne de commande", items: options.length ? [{ id: "options", kind: "config", name: "Options de la ligne de commande", fields: [["Options", options.length]], table: { head: ["Option", "Description", "Fichier"], rows: options.map(o => [o.noms, o.description || "—", o.fichier]) }, wide: true }] : [] },
	{ id: "environnement", title: "Variables d'environnement", items: env.size ? [{ id: "environnement", kind: "config", name: "Variables d'environnement lues", fields: [["Variables", env.size]], table: { head: ["Variable", "Lue dans"], rows: [...env].sort().map(([n, s]) => [n, [...s].join(", ")]) }, wide: true }] : [] },
	{ id: "construction", title: "Options de construction", intro: "option() et variables de cache CMake, définitions passées au compilateur (-D, DEFINES), CONFIG de qmake.",
		items: [...new Set(optionsBuild.map(o => o.f))].sort().map(fb => { const rows = optionsBuild.filter(o => o.f === fb).map(o => [o.nom, valeur(o.nom, o.v), o.sorte, o.info || "—"]); return { id: "construction:" + fb, kind: "config", name: fb, fields: [["Entrées", rows.length]], table: { head: ["Nom", "Valeur", "Sorte", "Description"], rows }, wide: true }; }) },
	{ id: "constantes", title: "Constantes", intro: "constexpr et const hors des fonctions, membres static const des classes, et #define, fichier par fichier.",
		items: parFichierConf(constantes, ["Nom", "Type", "Valeur"], "constantes") },
	{ id: "globales", title: "Variables globales", intro: "Variables modifiables hors des fonctions : globales du programme, static d'un fichier, membres static non const. Lues par motifs, sans compiler : il peut en manquer.",
		items: parFichierConf(globales, ["Nom", "Type", "Valeur initiale", "Portée"], "globales", rows => rows.length > 1 ? `${rows.length} variables globales` : "1 variable globale") },
].filter(s => s.items.length);
const nConf = sectionsConf.reduce((n, s) => n + s.items.reduce((m, i) => m + (i.table ? i.table.rows.length : 0), 0), 0);
if (sectionsConf.length) tabs.push({ id: "configuration", label: "Configuration", intro: VALEURS
	? "Ce qui règle le logiciel sans toucher au code, et les valeurs fixées dans le code, telles qu'écrites dans le dépôt. Une valeur qui ressemble à une adresse ou dont le nom évoque un secret est masquée ; les autres sont montrées (VALEURS dans l'exporteur : false pour les noms seuls)."
	: "Ce qui règle le logiciel sans toucher au code, et ce qui est fixé dans le code : les noms seuls (VALEURS = false dans l'exporteur).", sections: sectionsConf });
const sectionsDeps = [
	{ id: "sous-modules", title: "Sous-modules Git", items: sousModules.map(s => sansVide({ id: "sous-module:" + s.chemin, kind: "dependance", name: s.chemin, badges: ["sous-module"],
		fields: [...champ("Dépôt", s.depot), ["Commit fixé", s.commit || "inconnu (hors git)"], ...champ("Branche suivie", s.branch)] })) },
	...["Module Qt", "Bibliothèque", "Bibliothèque (vcpkg)", "Bibliothèque (Conan)"].map(sorte => ({ id: ancre(sorte), title: sorte === "Module Qt" ? "Modules Qt" : sorte.replace("Bibliothèque", "Bibliothèques"),
		items: [...deps.values()].filter(d => d.sorte === sorte).sort((a, b) => a.nom.localeCompare(b.nom)).map(d => ({ id: d.id, kind: "dependance", name: d.nom, fields: [...champ("Version demandée", d.version), ["Déclaré dans", [...d.fichiers].sort()]] })) })),
	{ id: "cibles", title: "Cibles de construction", items: ciblesBuild.map(c => ({ id: "cible:" + c.nom, kind: "cible", name: c.nom, fields: [["Type", c.type], ["Fichier", c.fichier]] })) },
].filter(s => s.items.length);
// Une même cible déclarée deux fois (CMake et qmake) : une fiche.
for (const s of sectionsDeps) s.items = s.items.filter((x, i, l) => l.findIndex(y => ancre(y.id) === ancre(x.id)) === i);
if (sectionsDeps.length) tabs.push({ id: "dependances", label: "Dépendances", intro: "Sous-modules (commit fixé, nom du dépôt sans son adresse), modules Qt, bibliothèques et cibles, lus dans .gitmodules, CMake, qmake, vcpkg et Conan.", sections: sectionsDeps });

const commit = git("rev-parse", "--short", "HEAD") || "hors git";
const data = { title: TITRE, subtitle: `Carte du code · ${commit}${NOUVELLE_VERSION ? ` · nouvelle version en parallèle : ${NOUVELLE_VERSION}` : ""}`, generated: new Date().toISOString(),
	kinds: { ecran: "Écran", fonction: "Fonction", classe: "Classe", module: "Module", test: "Tests", config: "Configuration", dependance: "Dépendance", cible: "Cible" },
	ui: { fb: { cats: CATS } }, tabs };
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
fs.writeFileSync(out, JSON.stringify(data, null, "\t"));
const n = tabs.reduce((t, o) => t + o.sections.reduce((u, s) => u + s.items.length, 0), 0);
console.log(`export OK : ${tabs.length} onglets, ${n} éléments (${ecrans.length} écrans, ${fonctions.length} fonctions, ${classes.length} classes, ${suites.size} suites de tests${suites.size ? "" : " (aucune reconnue : voir l'onglet Tests)"}, ${nConf} entrées de configuration, ${deps.size + sousModules.length} dépendances) -> ${out}`);
```

**Rendre les `.ui` en images sans lancer l'application** (non vérifié ici, faute de Qt sur le poste où la méthode est tenue : à vérifier au premier usage, et à corriger dans ce document). `QUiLoader` construit chaque formulaire tel que Qt Designer le décrit, sans la logique de l'application ni ses données ; un widget personnalisé (promu) y apparaît comme un widget de base. Construire avec le Qt du projet (`vaevia executable` pour retrouver `qmake` ou `cmake` sur ce poste ; sinon demander le chemin, § 4 « Logiciel à lancer »), puis lancer depuis la racine du dépôt :
```
captures-ui <racine du dépôt> <dossier de travail>/ecrans-ui
```

`tools/site-retours/captures-ui/main.cpp`
```cpp
// Rend chaque formulaire Qt Designer (.ui) du dépôt en PNG : <sortie>/<nom du formulaire>.png, que export-code.mjs lit.
#include <QApplication>
#include <QDirIterator>
#include <QFile>
#include <QFileInfo>
#include <QDir>
#include <QUiLoader>
#include <QWidget>
#include <QRegularExpression>
int main(int argc, char *argv[]) {
    QApplication app(argc, argv);
    if (argc < 3) { qWarning("captures-ui <racine> <sortie>"); return 2; }
    const QString racine = QString::fromLocal8Bit(argv[1]), sortie = QString::fromLocal8Bit(argv[2]);
    QDir().mkpath(sortie);
    QUiLoader chargeur;
    int n = 0, ratees = 0;
    QDirIterator it(racine, {"*.ui"}, QDir::Files, QDirIterator::Subdirectories);
    while (it.hasNext()) {
        const QString chemin = it.next();
        if (chemin.contains(QRegularExpression("/(build[^/]*|\\.git|third_?party|vendor)/"))) continue;
        QFile f(chemin);
        if (!f.open(QFile::ReadOnly)) { ++ratees; continue; }
        const QByteArray contenu = f.readAll(); f.seek(0);
        QRegularExpressionMatch m = QRegularExpression("<class>\\s*(\\w+)\\s*</class>").match(QString::fromUtf8(contenu));
        const QString nom = m.hasMatch() ? m.captured(1) : QFileInfo(chemin).baseName();
        QWidget *w = chargeur.load(&f);
        if (!w) { qWarning("%s : %s", qPrintable(chemin), qPrintable(chargeur.errorString())); ++ratees; continue; }
        w->ensurePolished();
        if (w->size().isEmpty()) w->adjustSize();
        w->grab().save(sortie + "/" + nom + ".png");
        delete w; ++n;
    }
    qInfo("captures OK : %d formulaires%s -> %s", n, ratees ? qPrintable(QString(", %1 ratés").arg(ratees)) : "", qPrintable(sortie));
    return ratees ? 1 : 0;
}
```

`tools/site-retours/captures-ui/CMakeLists.txt`
```cmake
cmake_minimum_required(VERSION 3.16)
project(captures-ui LANGUAGES CXX)
find_package(Qt6 REQUIRED COMPONENTS Widgets UiTools)   # Qt 5 : Qt5 et Qt5::…
add_executable(captures-ui main.cpp)
target_link_libraries(captures-ui PRIVATE Qt6::Widgets Qt6::UiTools)
```
Sans affichage (CI, session sans bureau) : `-platform offscreen` en argument, ou `QT_QPA_PLATFORM=offscreen`. Sous Windows, `windeployqt` place à côté de l'exécutable les DLL de Qt qu'il lui faut (même chose pour lancer l'application elle-même hors de Qt Creator). Le dossier de build de `captures-ui` reste hors du dépôt.

## Node (application web, outil)

`tools/site-retours/export.mjs`
```js
// node tools/site-retours/export.mjs --out=<chemin du json hors dépôt>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const out = process.argv.find(a => a.startsWith("--out="))?.slice(6);
if (!out || path.resolve(out).startsWith(root + path.sep)) { console.error("--out=<chemin hors dépôt> obligatoire"); process.exit(2); }
const read = p => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const features = read("src/config/features.json");                  // la config que l'appli charge vraiment
const routes = read("src/routes.json");
let commit = "hors git";
try { commit = execSync("git rev-parse --short HEAD", { cwd: root, stdio: ["ignore", "pipe", "ignore"] }).toString().trim(); } catch { }
const PARAMS = { rounding: "Arrondi", min_share: "Part minimale", day: "Jour" };   // liste blanche : rien d'autre ne sort
const data = {
  title: "Mon appli", subtitle: `Revue · ${commit}`, generated: new Date().toISOString(),
  kinds: { fonction: "Fonctionnalité", ecran: "Écran" },
  ui: { fb: { cats: [["bug", "Bug"], ["ergonomie", "Ergonomie"], ["texte", "Texte"], ["idee", "Idée"], ["autre", "Autre"]] } },
  tabs: [
    { id: "fonctions", label: "Fonctionnalités", sections: [{ id: "toutes", title: "Fonctionnalités",
      items: Object.entries(features).map(([key, f]) => ({ id: key, kind: "fonction", name: f.label,
        fields: [["Active", f.enabled], ...Object.entries(f.params).filter(([k]) => k in PARAMS).map(([k, v]) => [PARAMS[k], v])] })) }] },
    { id: "ecrans", label: "Écrans", galerie: true, sections: [{ id: "routes", title: "Routes",
      items: routes.map(r => ({ id: "route:" + r.path, kind: "ecran", name: r.title, fields: [["Route", r.path]],
        links: r.features.map(k => [features[k].label, "#fonctions--" + k]) })) }] },   // id brut : le build réduit l'ancre
  ],
};
fs.writeFileSync(out, JSON.stringify(data, null, "\t"));
console.log(`export OK : ${data.tabs.length} onglets -> ${out}`);
```
- Lire les JSON avec `fs` (pas `import … with { type: "json" }`).
- Config en TypeScript, alias de chemins ou code qui dépend du navigateur : faire écrire la config par l'application elle-même (script du projet qui importe le module et l'écrit en JSON), puis la lire ici. Ne jamais recopier les valeurs.

## Python (logiciel, outil, configuration)

Exemple : les paramètres et seuils d'alarme d'un logiciel de supervision, lus dans le fichier que le logiciel charge.

`tools/site-retours/export.py` (lancé comme script, jamais importé : le tiret du dossier ne gêne pas)
```python
"""python tools/site-retours/export.py --out <chemin du json hors dépôt>"""
import argparse, json, datetime, pathlib, sys, tomllib

ap = argparse.ArgumentParser(); ap.add_argument("--out", required=True); a = ap.parse_args()
root = pathlib.Path(__file__).resolve().parents[2]
out = pathlib.Path(a.out).resolve()
if out.is_relative_to(root): sys.exit("--out doit être hors dépôt")
cfg = tomllib.loads((root / "config" / "alarmes.toml").read_text(encoding="utf-8"))   # le fichier que le logiciel lit
NIVEAUX = {"info": "muted", "alerte": "warn", "critique": "bad"}
items = [{"id": key, "kind": "alarme", "name": al["libelle"],          # ref stable : la clé de l'alarme
          "badges": [{"text": al["niveau"], "tone": NIVEAUX.get(al["niveau"], "muted")}],
          "fields": [["Seuil", al["seuil"]], ["Unité", al["unite"]], ["Délai (s)", al["delai_s"]]]}
         for key, al in cfg["alarmes"].items()]
data = {"title": "Supervision", "generated": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
        "kinds": {"alarme": "Alarme"},
        "ui": {"fb": {"cats": [["seuil", "Seuil"], ["libelle", "Libellé"], ["ergonomie", "Ergonomie"], ["bug", "Bug"], ["autre", "Autre"]]}},
        "tabs": [{"id": "alarmes", "label": "Alarmes", "sections": [{"id": "toutes", "title": "Alarmes", "items": items}]}]}
out.write_text(json.dumps(data, ensure_ascii=False, indent="\t", allow_nan=False), encoding="utf-8")
print(f"export OK : {len(items)} alarmes -> {out}")
```
(Python 3.11+ pour `tomllib` et `datetime.UTC`.)

## Markdown (pages de design, document, Wiki)

Sert aux projets sans code (`METHODE.md` § 5) : documents déjà écrits par l'équipe, dans leur dossier, ou pages écrites dans `design/` ; et à tout document en Markdown. Un onglet par fichier ; un `.docx` se convertit d'abord en `.md` à côté de l'original (§ 5.1).

Ce que l'exporteur reconnaît, dans la forme où les équipes écrivent déjà (on adapte l'exporteur, jamais les pages) :

| Dans la page | Sur le Wiki |
|---|---|
| texte avant le premier `##` | chapeau de l'onglet |
| `## Titre` sans `###` ni catalogue | une fiche (page « plate » : toutes ses fiches dans une section) |
| `## Famille` puis des `### Élément` | une section, une fiche par `###` |
| tableau dont la 1re colonne est `id`, `ref`, `Nom` ou `Name` (3 colonnes au moins) | une fiche par ligne, les autres colonnes en champs ; une colonne `Image` (ou `Icône`) donne l'image |
| puces `- **Clé** : valeur` ; tableau à deux colonnes | champs (`1,5` devient un nombre, affiché « 1,5 ») |
| autre tableau | `table` de la fiche (le premier seulement) |
| première image `![](chemin local)` | image de la fiche (png, jpg, webp, gif, svg ; 200 Kio au plus, sans réduction : sinon, pas d'image et le résumé le compte) |
| blocs de code | ignorés |

Réglages en tête du fichier :
- `DOCS` : le dossier des pages, celui où l'équipe les tient ;
- `SORTES` : la sorte des fiches de chaque page (`{ creatures: ["creature", "Créature"] }`), ce qui évite de toucher aux pages ; à défaut, la clé `sorte:` de l'en-tête, sinon `section` ;
- `ORDRE` : les pages à mettre en tête des onglets ;
- `CATS` : les types de retour du domaine.

En-tête facultatif en tête de fichier, entre deux lignes `---`, une clé par ligne :
```
---
id: alarmes
titre: Alarmes et alertes
statut: specifie
origine: atelier
responsable: Camille
---
```
- `id` : l'identifiant stable de la page ; il donne l'onglet et le début des refs, et survit au renommage du fichier. Sans lui, c'est le chemin du fichier.
- `statut` : `idee`, `specifie`, `en-cours`, `implemente` ou `ecart`.
- `origine` : `equipe`, `deduit`, `atelier` ou `agent`.
- `source` : le fichier d'origine d'une page convertie (`economie.docx`).
- `sorte`, `libelle` : la sorte des fiches, et son libellé.

`statut`, `origine` et `source` sont affichés en tête de l'onglet. `statut` et `origine` passent aussi sur chaque fiche de la page (badges, filtre « proposé par l'agent » du Wiki).

La ref d'une fiche est `<id de la page>#<ancre>`. L'ancre est l'ancre explicite `{#id}` en fin de titre, sinon le titre réduit, et pour une ligne de catalogue, la colonne `id`, sinon le nom réduit. Sans ancre explicite, un titre ou un nom renommé détache ses retours, et deux ancres identiques dans une page reçoivent `-2`, `-3` selon leur ordre (l'exporteur le signale). Poser des ancres dans les pages de l'équipe se fait avec son accord (§ 5.1). Le balisage simple (`**`, `_`, `` ` ``, liens, puces) est retiré du texte.

`tools/site-retours/export-md.mjs` (vérifié avec `build.js` sur un dossier de documents de jeu : prose, catalogue, `###` avec puces et images, tableaux à deux colonnes)
```js
// node tools/site-retours/export-md.mjs --out=<chemin du json hors dépôt>
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const DOCS = path.join(root, "design");    // dossier des pages (sous-dossiers compris) : celui où l'équipe les tient
const TITRE = "Design du projet", MAX = 600, IMAGE_MAX = 200 * 1024;   // titre du Wiki, longueur des extraits, poids d'image
const SORTES = {};    // sorte des fiches par id de page, sans toucher aux pages : { creatures: ["creature", "Créature"] } (sinon l'en-tête sorte:)
const ORDRE = [];     // ids de page à mettre en tête des onglets, dans cet ordre (les autres suivent par nom de fichier)
const CATS = null;   // types de retour du domaine (METHODE § 4), ex. [["fort","Trop fort"],["faible","Trop faible"],["texte","Texte"],["idee","Idée"],["autre","Autre"]]
const out = process.argv.find(a => a.startsWith("--out="))?.slice(6);
if (!out || path.resolve(out).startsWith(root + path.sep)) { console.error("--out=<chemin hors dépôt> obligatoire"); process.exit(2); }
const slug = s => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "x";
const RESERVED = new Set(["settings", "sidebar", "customize", "upgrade", "downloads", "nouveautes", "mesures", "a-valider", "changements"]);
const STATUTS = { idee: "idée", specifie: "spécifié", "en-cours": "en cours", implemente: "implémenté", ecart: "écart" };
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml" };
const plain = s => s.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/(\*\*|__)(.+?)\1/g, "$2")
  .replace(/(^|[^\w*])[*_]([^*_\n]+)[*_](?=[^\w*]|$)/g, "$1$2").replace(/`([^`]+)`/g, "$1").replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "• ").replace(/^#{4,6}\s+/gm, "");
const cells = l => l.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
const valeur = v => /^-?\d+(?:[.,]\d+)?$/.test(v) ? Number(v.replace(",", ".")) : v || "—";   // « 1,5 » → 1.5, affiché « 1,5 »
const files = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith(".md") ? [path.join(d, e.name)] : []).sort();
let manquantes = 0;
function image(src, depuis) {                // ![](chemin local) → URI data: ; rien (et compté) si absente, lointaine ou trop lourde
  const f = path.resolve(path.dirname(depuis), decodeURI(src.trim().replace(/^<|>$/g, "")));
  const mime = MIME[path.extname(f).toLowerCase()];
  if (/^[a-z]+:/i.test(src) || !mime || !fs.existsSync(f) || fs.statSync(f).size > IMAGE_MAX) { manquantes++; return null; }
  return `data:${mime};base64,${fs.readFileSync(f).toString("base64")}`;
}
// Contenu d'un bloc : puces « **Clé** : valeur » et tableaux à deux colonnes → champs ; tableau plus large → table, ou
// catalogue (1re colonne « id », « ref », « nom » ou « name ») : une fiche par ligne ; première image → image ; le reste → texte.
function lire(lines, fichier) {
  const r = { fields: [], tables: [], catalogues: [], img: null, text: [] };
  let fence = false;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^\s*(`{3}|~{3})/.test(l)) { fence = !fence; continue; }
    if (fence) continue;                                       // code : ni texte ni champ
    if (/^\s*\|/.test(l) && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i + 1] || "") && (lines[i + 1] || "").includes("-")) {
      const head = cells(l), rows = []; i += 2;
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
      i--;
      if (head.length >= 3 && /^(id|ref|nom|name)$/i.test(plain(head[0]))) r.catalogues.push({ head, rows });
      else if (head.length === 2) rows.forEach(x => r.fields.push([plain(x[0] || "—"), valeur(plain(x[1] || ""))]));
      else r.tables.push({ head: head.map(plain), rows: rows.map(x => head.map((_, k) => plain(x[k] ?? ""))) });
      continue;
    }
    const puce = l.match(/^\s*[-*+]\s+\*\*([^*]+?)\s*:?\*\*\s*:?\s*(.+)$/);
    if (puce) { r.fields.push([plain(puce[1]), valeur(plain(puce[2]).trim())]); continue; }
    const im = !r.img && l.match(/!\[[^\]]*\]\(([^)\s]+)[^)]*\)/);
    if (im) r.img = image(im[1], fichier);
    r.text.push(l);
  }
  const body = plain(r.text.join("\n")).replace(/\n{3,}/g, "\n\n").trim();
  r.body = body.length > MAX ? body.slice(0, body.lastIndexOf(" ", MAX)) + " …" : body;
  return r;
}
const fiche = (id, kind, name, c) => ({ id, kind, name, ...(c.img ? { image: c.img } : {}), ...(c.fields.length ? { fields: c.fields } : {}),
  ...(c.tables[0] ? { table: c.tables[0] } : {}), ...(c.body ? { text: c.body } : {}) });
const tabs = [], tabIds = new Set(), kinds = { section: "Section" };
for (const file of files(DOCS)) {
  const rel = path.relative(DOCS, file).replace(/\\/g, "/").replace(/\.md$/, "");
  let lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  const meta = {};
  if (lines[0] === "---") {                                   // en-tête facultatif : « clé: valeur », une par ligne
    const end = lines.indexOf("---", 1);
    if (end > 0) { for (const l of lines.slice(1, end)) { const m = l.match(/^(\w+):\s*(.*?)\s*$/); if (m) meta[m[1]] = m[2]; } lines = lines.slice(end + 1); }
  }
  const pageId = meta.id || rel, [s0, lib] = SORTES[pageId] || [meta.sorte, meta.libelle];
  const sorte = s0 ? slug(s0).replace(/-/g, "_") : "section";
  if (sorte !== "section") kinds[sorte] = lib || s0[0].toUpperCase() + s0.slice(1);
  let tabId = slug(pageId); if (RESERVED.has(tabId) || tabId.startsWith("comment-")) tabId = "doc-" + tabId;
  if (tabIds.has(tabId)) { console.error(`${rel} : id de page « ${pageId} » déjà pris`); process.exit(1); }
  tabIds.add(tabId);
  // Découpage : préambule, blocs « ## », sous-blocs « ### ». Ancre explicite {#id} lue en priorité.
  const blocs = [{ head: "Introduction", anchor: "introduction", lines: [], subs: [] }];
  let title = meta.titre || "", fence = false;
  for (const line of lines) {
    if (/^\s*(`{3}|~{3})/.test(line)) fence = !fence;
    const h = !fence && line.match(/^(#{1,3}) (.+?)\s*(?:\{#([\w.-]+)\})?\s*$/);
    if (h && h[1] === "#" && !title) { title = plain(h[2]); continue; }
    if (h && h[1] === "##") { blocs.push({ head: plain(h[2]), anchor: h[3] || slug(h[2]), lines: [], subs: [] }); continue; }
    if (h && h[1] === "###") { blocs.at(-1).subs.push({ head: plain(h[2]), anchor: h[3] || slug(h[2]), lines: [] }); continue; }
    const b = blocs.at(-1); (b.subs.at(-1) || b).lines.push(line);
  }
  title ||= rel;
  const refs = new Map();
  const ref = a => { const n = (refs.get(a) || 0) + 1; refs.set(a, n);
    if (n > 1) console.warn(`attention : ${rel} : ancre « ${a} » en double, ref ${a}-${n} (dépend de l'ordre ; ajouter {#id})`);
    return `${pageId}#${a}${n > 1 ? "-" + n : ""}`; };
  const sections = []; let preambule = "";
  const lus = blocs.map(b => ({ b, c: lire(b.lines, file) }));
  const structure = lus.some(({ b, c }) => b.subs.length || c.catalogues.length);   // familles : une section par « ## »
  for (const { b, c } of lus) {
    const vide = !c.body && !c.fields.length && !c.tables.length && !c.img;
    if (b === blocs[0] && !c.fields.length && !c.tables.length && !c.img && !c.catalogues.length) { preambule = c.body; continue; }   // texte seul : en tête d'onglet
    const items = [];
    if (!vide) items.push(fiche(ref(b.anchor), structure ? "section" : sorte, b.head, c));
    for (const s of b.subs) items.push(fiche(ref(s.anchor), sorte, s.head, lire(s.lines, file)));
    for (const cat of c.catalogues) {
      const k = cat.head.map(h => plain(h).toLowerCase());
      const iNom = k.findIndex(h => h === "nom" || h === "name"), iImg = k.findIndex(h => /^(image|icône|icone|illustration)$/.test(h));
      for (const row of cat.rows) {
        const nom = plain(row[iNom >= 0 ? iNom : 0] || ""), id = /^(id|ref)$/.test(k[0]) ? plain(row[0]) : slug(nom);
        if (!nom && !id) continue;
        const img = iImg >= 0 ? (row[iImg].match(/\(([^)\s]+)/) || [, row[iImg]])[1] : "";
        const fields = row.map((v, j) => [plain(cat.head[j]), valeur(plain(v))]).filter((_, j) => j !== 0 && j !== iNom && j !== iImg);
        const im = img ? image(img, file) : null;
        items.push({ id: ref(id), kind: sorte, name: nom || id, ...(im ? { image: im } : {}), ...(fields.length ? { fields } : {}) });
      }
    }
    if (c.tables.length > 1) console.warn(`attention : ${rel} « ${b.head} » : ${c.tables.length} tableaux, seul le premier est affiché`);
    if (!items.length) continue;
    if (structure || !sections.length) sections.push({ id: structure ? slug(b.anchor) : "sections", title: structure ? b.head : title, items });
    else sections[0].items.push(...items);
  }
  for (const s of sections) for (const it of s.items) {          // statut et origine de la page : ceux de ses fiches
    if (STATUTS[meta.statut]) it.statut = meta.statut;
    if (["equipe", "deduit", "atelier", "agent"].includes(meta.origine)) it.origine = meta.origine;
  }
  const etat = [meta.statut && "Statut : " + (STATUTS[meta.statut] || meta.statut), meta.origine && "origine : " + meta.origine,
    meta.responsable && "responsable : " + meta.responsable, meta.source && "source : " + meta.source].filter(Boolean).join(" · ");
  const intro = [etat, preambule.replace(/\s+/g, " ")].filter(Boolean).join(" — ");
  if (sections.length) tabs.push({ id: tabId, label: title, ...(intro ? { intro } : {}), sections, rang: ORDRE.includes(pageId) ? ORDRE.indexOf(pageId) : ORDRE.length });
}
tabs.sort((a, b) => a.rang - b.rang).forEach(t => delete t.rang);   // tri stable : l'ordre des fichiers reste pour les autres
fs.writeFileSync(out, JSON.stringify({ title: TITRE, generated: new Date().toISOString(), kinds, ...(CATS ? { ui: { fb: { cats: CATS } } } : {}), tabs }, null, "\t"));
const n = tabs.reduce((s, t) => s + t.sections.reduce((u, x) => u + x.items.length, 0), 0);
console.log(`export OK : ${tabs.length} pages, ${n} fiches${manquantes ? `, ${manquantes} image(s) introuvable(s), lointaine(s) ou trop lourde(s)` : ""} -> ${out}`);
```
Garder les extraits courts : le Wiki sert à commenter, pas à relire tout le texte. Quand le code du projet arrive, ajouter un exporteur de données à côté (deux sources fusionnées dans le même `data.json`, onglets distincts) : le Wiki montre alors l'intention (pages de design) à côté de ce qui existe (données).
