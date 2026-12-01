// Code existant (30/11/2026 ; 01/12 : logiciel qui continue d'évoluer, nouvelle version éventuelle à côté) : l'exporteur « carte du code » C++ / Qt, extrait tel quel de
// methode/exporteurs.md, tourne sur un faux projet Qt (formulaires .ui, QML, 300 classes, QTest, GoogleTest, Catch2,
// CMake, qmake, vcpkg, Conan, un sous-module) ; build.js accepte le résultat ; rien de généré, de tiers ni de secret
// n'en sort (adresse du sous-module, corps de fonction) ; METHODE § 4 dit quand et comment cadrer ce cas. Aucun serveur.
import { test, describe, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { dossierTemp, nettoyer } from "../../serveur/test/aide.ts";
import { RACINE } from "./aide-cli.ts";

const METHODE = fs.readFileSync(path.join(RACINE, "methode", "METHODE.md"), "utf8");
const EXPORTEURS = fs.readFileSync(path.join(RACINE, "methode", "exporteurs.md"), "utf8");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==", "base64");

const FENETRE = `<?xml version="1.0" encoding="UTF-8"?>
<ui version="4.0">
 <class>FenetrePrincipale</class>
 <widget class="QMainWindow" name="FenetrePrincipale">
  <property name="windowTitle"><string>Banc de mesure</string></property>
  <widget class="QWidget" name="centre">
   <widget class="QGroupBox" name="groupe"><property name="title"><string>Capteurs &amp; seuils</string></property>
    <widget class="QLabel" name="lblSeuil"><property name="text"><string>Seuil d'alerte (°C)</string></property></widget>
    <widget class="QCheckBox" name="chkAuto"><property name="text"><string>Arrêt &amp;automatique</string></property></widget>
    <widget class="QPushButton" name="btnDemarrer"><property name="text"><string>&amp;Démarrer</string></property></widget>
    <widget class="QPushButton" name="btnArreter"><property name="text"><string>Arrêter</string></property></widget>
   </widget>
   <widget class="QTabWidget" name="onglets">
    <widget class="QWidget" name="ongletCourbes"><attribute name="title"><string>Courbes</string></attribute></widget>
   </widget>
  </widget>
  <widget class="QMenuBar" name="barre">
   <widget class="QMenu" name="menuFichier">
    <property name="title"><string>&amp;Fichier</string></property>
    <addaction name="actionOuvrir"/>
    <addaction name="actionExporter"/>
   </widget>
  </widget>
  <action name="actionOuvrir"><property name="text"><string>&amp;Ouvrir une campagne…</string></property><property name="shortcut"><string>Ctrl+O</string></property></action>
  <action name="actionExporter"><property name="text"><string>Exporter en CSV</string></property><property name="statusTip"><string>Écrit les mesures affichées</string></property></action>
  <action name="actionCache"/>
 </widget>
</ui>
`;
const DIALOGUE = `<ui version="4.0"><class>DialogueReglages</class><widget class="QDialog" name="DialogueReglages">
 <property name="windowTitle"><string>Réglages</string></property>
 <widget class="QDialogButtonBox" name="boutons"/>
 <widget class="QLabel" name="l"><property name="text"><string>Port série</string></property></widget>
</widget></ui>
`;
const ENTETE_FENETRE = `#pragma once
#include <QMainWindow>
namespace Ui { class FenetrePrincipale; }
enum class Mode { Arret, Mesure };
/// Fenêtre principale du banc. Elle affiche les capteurs et pilote les campagnes.
class FenetrePrincipale : public QMainWindow
{
    Q_OBJECT
    Q_PROPERTY(int seuil READ seuil WRITE setSeuil NOTIFY seuilChange)
public:
    explicit FenetrePrincipale(QWidget *parent = nullptr);
    ~FenetrePrincipale() override;
    int seuil() const { return calculerSeuil("secret_de_calcul"); }
signals:
    void seuilChange(int v);
    void campagneTerminee();
public slots:
    void demarrer();
private slots:
    void surMesure(double v) { if (v > 1) { journaliser(); } }
private:
    Ui::FenetrePrincipale *ui;
    struct Interne { int a; };
};
`;
const ENTETE_MODELE = `#pragma once
#include <QAbstractTableModel>
/**
 * @brief Modèle des mesures affichées dans le tableau.
 * Détail qui ne doit pas sortir.
 */
class BANC_EXPORT ModeleMesures final : public QAbstractTableModel, private Journal<int, double>
{
    Q_OBJECT
public:
    int rowCount(const QModelIndex &) const override;
Q_SIGNALS:
    void recharge();
};
template <class T> class Tampon { T t; };
class Avant;
`;
const TEST_QT = `#include <QtTest>
#include "fenetreprincipale.h"
class TestFenetre : public QObject
{
    Q_OBJECT
private slots:
    void initTestCase();
    void demarrer_lance_la_mesure();
    void seuil_data();
    void seuil();
    void cleanup();
};
void TestFenetre::seuil() { FenetrePrincipale f; ModeleMesures m; }
QTEST_MAIN(TestFenetre)
#include "tst_fenetre.moc"
`;

describe("code existant : exporteur « carte du code » C++ / Qt et METHODE § 4", () => {
	const tmp = dossierTemp("code-existant");
	after(() => nettoyer(tmp));

	function preparer(reglages: (code: string) => string = c => c) {
		const depot = path.join(tmp, "depot-" + Math.random().toString(36).slice(2, 8));
		const ecrire = (rel: string, c: string | Buffer) => { const f = path.join(depot, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); };
		const m = EXPORTEURS.match(/`tools\/site-retours\/export-code\.mjs`[^\n]*\n```js\n([\s\S]*?)\n```/);
		assert.ok(m, "bloc de l'exporteur dans exporteurs.md");
		ecrire("tools/site-retours/export-code.mjs", reglages(m![1]));
		ecrire("src/ui/fenetreprincipale.ui", FENETRE);
		ecrire("src/ui/dialoguereglages.ui", DIALOGUE);
		ecrire("src/ui/fenetreprincipale.h", ENTETE_FENETRE);
		ecrire("src/ui/fenetreprincipale.cpp", '#include "ui_fenetreprincipale.h"\nFenetrePrincipale::FenetrePrincipale(QWidget *p) : QMainWindow(p), ui(new Ui::FenetrePrincipale) {}\n');
		ecrire("src/donnees/modelemesures.h", ENTETE_MODELE);
		ecrire("qml/Tableau.qml", 'import QtQuick 2.15\n// Rectangle { faux }\nItem {\n  Text { text: qsTr("Vitesse du vent") }\n  Button { text: qsTr("Valider") }\n}\n');
		for (let i = 0; i < 300; i++) ecrire(`src/capteurs/famille${i % 6}/capteur${i}.h`, `#pragma once\nclass Capteur${i} : public CapteurBase\n{\npublic:\n    double lire();\n};\n`);
		ecrire("src/capteurs/capteurbase.h", "#pragma once\n#include <QObject>\nclass CapteurBase : public QObject\n{\n    Q_OBJECT\nsignals:\n    void valeur(double v);\n};\n");
		// Code généré, build, tiers et sous-module : rien n'en sort.
		ecrire("src/ui/moc_fenetreprincipale.cpp", "class Genere : public QObject { };\n");
		ecrire("src/ui/ui_fenetreprincipale.h", "class UiGenere { };\n");
		ecrire("build-Desktop_Qt_6-Release/x.h", "class DansLeBuild { };\n");
		ecrire("third_party/lib/y.h", "class Tierce { };\n");
		ecrire("libs/proto/z.h", "class DansLeSousModule { };\n");
		ecrire("tests/tst_fenetre.cpp", TEST_QT);
		ecrire("tests/test_capteurs.cpp", "#include <gtest/gtest.h>\nTEST(Capteurs, lecture_nominale) { Capteur1 c; }\nTEST_F(Capteurs, hors_plage) { }\nTEST(Journal, rotation) { }\n");
		ecrire("tests/scenarios_test.cpp", '#include <catch2/catch.hpp>\nTEST_CASE("une campagne complète, de bout en bout") { CapteurBase b; }\n');
		ecrire("CMakeLists.txt", "cmake_minimum_required(VERSION 3.16)\nproject(banc)\n# find_package(Commente)\nfind_package(Qt6 REQUIRED COMPONENTS Core Widgets SerialPort)\nfind_package(Protobuf 3.21 REQUIRED)\npkg_check_modules(USB REQUIRED IMPORTED_TARGET libusb-1.0>=1.0)\nqt_add_executable(banc src/main.cpp)\nadd_library(capteurs STATIC src/capteurs/capteurbase.h)\ntarget_link_libraries(banc PRIVATE Qt6::Widgets Qt6::Positioning)\n");
		ecrire("banc.pro", "TEMPLATE = app\nTARGET = banc\nQT += core gui \\\n  network\ngreaterThan(QT_MAJOR_VERSION, 4): QT += widgets\nLIBS += -L/opt/x -lproj -lz\n");
		ecrire("vcpkg.json", JSON.stringify({ name: "banc", dependencies: ["fmt", { name: "spdlog", "version>=": "1.12" }] }));
		ecrire("conanfile.txt", "[requires]\nboost/1.83.0\n\n[generators]\nCMakeDeps\n");
		ecrire(".gitmodules", '[submodule "libs/proto"]\n\tpath = libs/proto\n\turl = git@depots.interne.exemple:equipe/proto-messages.git\n\tbranch = stable\n');
		// Le sous-module : une entrée « gitlink » (160000) dans l'index, comme un vrai sous-module, sans réseau.
		const g = (...a: string[]) => { const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "core.autocrlf=false", ...a], { cwd: depot, encoding: "utf8" }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
		g("init", "-q");
		fs.rmSync(path.join(depot, "libs"), { recursive: true });
		g("update-index", "--add", "--cacheinfo", "160000,0123456789abcdef0123456789abcdef01234567,libs/proto");
		fs.mkdirSync(path.join(depot, "libs", "proto"), { recursive: true });
		fs.writeFileSync(path.join(depot, "libs", "proto", "z.h"), "class DansLeSousModule { };\n");
		g("add", "-A", "--", ".", ":!libs/proto"); g("commit", "-q", "-m", "x");
		return depot;
	}
	function exporter(depot: string, travail = path.join(tmp, "travail-" + path.basename(depot))) {
		fs.mkdirSync(travail, { recursive: true });
		const out = path.join(travail, "data.json");
		const r = spawnSync(process.execPath, [path.join(depot, "tools", "site-retours", "export-code.mjs"), "--out=" + out], { cwd: depot, encoding: "utf8" });
		assert.equal(r.status, 0, r.stderr);
		return { r, out, travail, data: JSON.parse(fs.readFileSync(out, "utf8")) };
	}
	const onglet = (data: any, id: string) => data.tabs.find((t: any) => t.id === id);
	const fiches = (data: any, id: string) => onglet(data, id).sections.flatMap((s: any) => s.items);
	const fiche = (data: any, tab: string, id: string) => fiches(data, tab).find((i: any) => i.id === id);
	const champ = (f: any, l: string) => f.fields.find((x: any) => x[0] === l)?.[1];

	test("cinq onglets lus dans le code ; build.js accepte ; poids sous 1 Mio avec 300 classes", () => {
		const { r, out, data } = exporter(preparer());
		assert.deepEqual(data.tabs.map((t: any) => t.id), ["ecrans", "fonctions", "classes", "tests", "dependances"]);
		assert.match(r.stdout, /export OK : 5 onglets, .*3 écrans, 2 fonctions, 304 classes, 4 suites de tests/);
		assert.deepEqual(data.ui.fb.cats.map((c: string[]) => c[1]), ["Bug", "Évolution", "Question"], "sans nouvelle version : types de retour de l'ancien seulement");
		assert.match(data.subtitle, /^Carte du code · [0-9a-f]{7,}$/);
		const b = spawnSync(process.execPath, [path.join(RACINE, "site", "build.js"), out, "--check", "--no-notes"], { encoding: "utf8" });
		assert.equal(b.status, 0, b.stdout + b.stderr);
		assert.ok(fs.statSync(out).size < 1024 * 1024, "data.json : " + fs.statSync(out).size);
	});

	test("écrans et fonctions : titre, boutons, textes, composants, classe porteuse ; actions avec menu et raccourci", () => {
		const { data } = exporter(preparer());
		const f = fiche(data, "ecrans", "FenetrePrincipale");
		assert.equal(f.name, "Banc de mesure"); assert.equal(f.subtitle, "src/ui/fenetreprincipale.ui");
		assert.equal(champ(f, "Type"), "QMainWindow");
		assert.deepEqual(champ(f, "Boutons"), ["Démarrer", "Arrêter"]);
		assert.deepEqual(f.list, ["Seuil d'alerte (°C)", "Arrêt automatique", "Capteurs & seuils", "Courbes"]);
		assert.ok(f.links.some((l: string[]) => l[1] === "#classes--FenetrePrincipale"), "classe qui porte le formulaire");
		assert.ok(f.links.some((l: string[]) => l[1] === "#fonctions--FenetrePrincipale.actionOuvrir"));
		assert.equal(fiche(data, "ecrans", "DialogueReglages").name, "Réglages");
		const q = fiche(data, "ecrans", "qml/Tableau.qml");
		assert.equal(champ(q, "Type"), "Item"); assert.deepEqual(q.list, ["Vitesse du vent", "Valider"]);
		const o = fiche(data, "fonctions", "FenetrePrincipale.actionOuvrir");
		assert.equal(o.name, "Ouvrir une campagne…"); assert.equal(champ(o, "Menu"), "Fichier"); assert.equal(champ(o, "Raccourci"), "Ctrl+O");
		assert.equal(fiche(data, "fonctions", "FenetrePrincipale.actionExporter").text, "Écrit les mesures affichées");
		assert.equal(fiches(data, "fonctions").length, 2, "une action sans texte n'est pas une fonction");
	});

	test("classes : modules, héritage, signaux, slots, propriétés, résumé ; ni code généré, ni tiers, ni sous-module, ni corps", () => {
		const { data, out } = exporter(preparer());
		const c = fiche(data, "classes", "FenetrePrincipale");
		assert.equal(c.subtitle, "src/ui/fenetreprincipale.h");
		assert.deepEqual(champ(c, "Hérite de"), ["QMainWindow"]);
		assert.equal(champ(c, "Signaux"), 2); assert.equal(champ(c, "Slots"), 2);
		assert.deepEqual(champ(c, "Propriétés"), ["seuil"]);
		assert.match(c.text, /^Fenêtre principale du banc\.\n\nSignaux : seuilChange, campagneTerminee\n\nSlots : demarrer, surMesure$/);
		assert.ok(c.badges.includes("Q_OBJECT"));
		assert.ok(c.links.some((l: string[]) => l[1] === "#ecrans--FenetrePrincipale"));
		assert.ok(c.links.some((l: string[]) => l[1] === "#tests--TestFenetre"));
		const mm = fiche(data, "classes", "ModeleMesures");
		assert.deepEqual(champ(mm, "Hérite de"), ["QAbstractTableModel", "Journal<int, double>"]);
		assert.match(mm.text, /^Modèle des mesures affichées dans le tableau\.\n\nSignaux : recharge$/);
		assert.deepEqual(champ(fiche(data, "classes", "Capteur7"), "Hérite de"), ["CapteurBase"]);
		assert.ok(fiche(data, "classes", "Capteur7").links.some((l: string[]) => l[1] === "#classes--CapteurBase"));
		assert.deepEqual(onglet(data, "classes").sections.map((s: any) => s.title).slice(0, 3), ["src/capteurs", "src/donnees", "src/ui"]);
		const noms = fiches(data, "classes").map((i: any) => i.id);
		for (const absent of ["Mode", "Interne", "Avant", "Genere", "UiGenere", "DansLeBuild", "Tierce", "DansLeSousModule", "TestFenetre", "Ui"]) assert.ok(!noms.includes(absent), absent);
		assert.ok(noms.includes("Tampon"));
		const brut = fs.readFileSync(out, "utf8");
		for (const secret of ["secret_de_calcul", "journaliser", "Détail qui ne doit pas sortir", "depots.interne.exemple", "git@"]) assert.ok(!brut.includes(secret), secret);
	});

	test("tests : QTest (slots privés sans init ni _data), GoogleTest par suite, Catch2 ; classes visées ; « lus, pas lancés »", () => {
		const { data } = exporter(preparer());
		assert.match(onglet(data, "tests").intro, /pas lancés/);
		const q = fiche(data, "tests", "TestFenetre");
		assert.equal(champ(q, "Cadre"), "QTest"); assert.deepEqual(q.list, ["demarrer_lance_la_mesure", "seuil"]);
		assert.deepEqual(q.links.map((l: string[]) => l[1]).sort(), ["#classes--FenetrePrincipale", "#classes--ModeleMesures"]);
		assert.deepEqual(fiche(data, "tests", "Capteurs").list, ["lecture_nominale", "hors_plage"]);
		assert.equal(champ(fiche(data, "tests", "Journal"), "Cadre"), "GoogleTest");
		assert.deepEqual(fiche(data, "tests", "scenarios_test").list, ["une campagne complète, de bout en bout"]);
		assert.ok(fiche(data, "classes", "CapteurBase").badges.some((b: any) => b.text === "testée"));
	});

	test("nouvelle version à côté (NOUVELLE_VERSION) : types de retour en plus, sous-titre, intro des tests ; build.js accepte", () => {
		const { data, out } = exporter(preparer(c => c.replace('const NOUVELLE_VERSION = "";', 'const NOUVELLE_VERSION = "React + Rust";')));
		assert.deepEqual(data.ui.fb.cats.map((c: string[]) => c[1]), ["Bug", "Évolution", "Question", "À reprendre dans la nouvelle version", "À revoir dans la nouvelle version", "Pas dans la nouvelle version"]);
		assert.match(data.subtitle, /^Carte du code · [0-9a-f]{7,} · nouvelle version en parallèle : React \+ Rust$/);
		assert.match(onglet(data, "tests").intro, /ce que la nouvelle version devra tenir/);
		assert.equal(spawnSync(process.execPath, [path.join(RACINE, "site", "build.js"), out, "--check", "--no-notes"], { encoding: "utf8" }).status, 0);
	});

	test("dépendances : sous-module (nom du dépôt, commit fixé, branche), Qt (CMake et qmake), bibliothèques, cibles", () => {
		const { data } = exporter(preparer());
		const s = fiche(data, "dependances", "sous-module:libs/proto");
		assert.equal(champ(s, "Dépôt"), "proto-messages"); assert.equal(champ(s, "Commit fixé"), "0123456789ab"); assert.equal(champ(s, "Branche suivie"), "stable");
		const qt = fiches(data, "dependances").filter((i: any) => i.id.startsWith("qt:")).map((i: any) => i.id).sort();
		assert.deepEqual(qt, ["qt:core", "qt:gui", "qt:network", "qt:positioning", "qt:serialport", "qt:widgets"]);
		assert.equal(champ(fiche(data, "dependances", "lib:protobuf"), "Version demandée"), "3.21");
		for (const id of ["lib:libusb-1.0", "lib:proj", "lib:z", "lib:fmt", "lib:spdlog", "lib:boost"]) assert.ok(fiche(data, "dependances", id), id);
		assert.ok(!fiche(data, "dependances", "lib:commente"), "commentaire CMake ignoré");
		assert.equal(champ(fiche(data, "dependances", "lib:boost"), "Version demandée"), "1.83.0");
		assert.deepEqual(["qt:gui", "qt:serialport"].map(id => fiche(data, "dependances", id).name), ["Qt Gui", "Qt SerialPort"]);
		assert.deepEqual(fiches(data, "dependances").filter((i: any) => i.kind === "cible").map((i: any) => i.id).sort(), ["cible:banc", "cible:capteurs"]);
	});

	test("captures : ecrans-ui/<formulaire>.png du dossier de travail ; au-delà de FICHES_MAX, une fiche par module", () => {
		const depot = preparer(c => c.replace("const FICHES_MAX = 600;", "const FICHES_MAX = 100;"));
		const travail = path.join(tmp, "travail-capt");
		fs.mkdirSync(path.join(travail, "ecrans-ui"), { recursive: true });
		fs.writeFileSync(path.join(travail, "ecrans-ui", "DialogueReglages.png"), PNG);
		const { data, out } = exporter(depot, travail);
		assert.match(fiche(data, "ecrans", "DialogueReglages").image, /^data:image\/png;base64,/);
		assert.equal(fiche(data, "ecrans", "FenetrePrincipale").image, undefined);
		const mod = fiche(data, "classes", "module:src/capteurs");
		assert.equal(champ(mod, "Classes"), 301); assert.equal(mod.table.rows.length, 301);
		assert.ok(fiche(data, "tests", "TestFenetre").links.every((l: string[]) => /^#classes--module:/.test(l[1])));
		assert.equal(spawnSync(process.execPath, [path.join(RACINE, "site", "build.js"), out, "--check", "--no-notes"], { encoding: "utf8" }).status, 0);
	});

	test("METHODE § 4 : le cas « code existant » (objectif, onglets, types de retour, rien d'inventé) ; § 0 permet la question de l'objectif", () => {
		const quatre = METHODE.slice(METHODE.indexOf("## 4. Créer ou refaire le Wiki"), METHODE.indexOf("## 5. "));
		assert.match(quatre, /\*\*Code existant\.\*\*[^\n]*fait évoluer[^\n]*les deux vivent alors en même temps/);
		assert.match(quatre, /Ne présume jamais une réécriture complète/);
		assert.match(quatre, /« Bug », « Évolution », « Question » pour l'ancien/);
		assert.match(quatre, /ne veut pas dire « à retirer de l'ancien »/);
		assert.doesNotMatch(METHODE, /reprendre ou réécrire|Garder tel quel/);
		assert.match(quatre, /exporteurs\.md`, « Code existant/);
		const zero = METHODE.slice(METHODE.indexOf("## 0. Mise en place"), METHODE.indexOf("## 1. Principes"));
		assert.match(zero, /Seule question permise : le chemin d'un logiciel à lancer[^\n]*s'il continue d'évoluer et si une nouvelle version se développe à côté/);
		assert.match(EXPORTEURS, /non vérifié ici/);
	});
});
