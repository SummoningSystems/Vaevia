// Code existant (30/11/2026 ; 01/12 : logiciel qui continue d'évoluer, nouvelle version éventuelle à côté) : l'exporteur « carte du code » C++ / Qt, extrait tel quel de
// methode/exporteurs.md, tourne sur un faux projet Qt (formulaires .ui, QML, 300 classes, QTest, GoogleTest, Catch2,
// CMake, qmake, vcpkg, Conan, un sous-module) ; build.js accepte le résultat ; rien de généré, de tiers ni de secret
// n'en sort (adresse du sous-module, corps de fonction) ; METHODE § 4 dit quand et comment cadrer ce cas. Aucun serveur.
// 01/12 : Écrans en galerie ; tests de tous les cadres courants, onglet Tests toujours là ; onglet Configuration.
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

const REGLAGES_H = `#pragma once
#ifndef REGLAGES_H
#define REGLAGES_H
#define BANC_VERSION "2.4.1"
#define DELAI_MAX_MS 2500 // millisecondes
#define CARRE(x) ((x) * (x))
namespace banc {
constexpr int FREQUENCE_HZ = 50;
const double SEUIL_ALERTE = 72.5;
static const char *MOT_DE_PASSE_ADMIN = "pas-a-sortir";
const char *SERVEUR_PAR_DEFAUT = "192.0.2.17";
extern int compteurGlobal;
class Limites
{
public:
    static constexpr int MAX_CAPTEURS = 300;
    static int instances;
    int nonStatique = 3;
    int calculer(int a) const { int dansLaMethode = a; return dansLaMethode; }
};
int calcul(int a);
}
#endif
`;
const REGLAGES_CPP = `#include "reglages.h"
#include <QSettings>
#include <QCommandLineParser>
namespace banc {
int compteurGlobal = 0;
static QString dernierFichier;
int Limites::instances = 0;
int calcul(int a) { int locale = a * 2; return locale; }
void charger()
{
    QSettings reglages;
    const int port = reglages.value("serie/port", 3).toInt();
    reglages.setValue("affichage/theme", "sombre");
    const QString chemin = qEnvironmentVariable("BANC_DONNEES");
    if (qgetenv("BANC_DEBUG") == "1") { }
    QCommandLineOption simulation(QStringList{"s", "simulation"}, QCoreApplication::translate("main", "Lance sans matériel."));
}
}
`;

describe("code existant : exporteur « carte du code » C++ / Qt et METHODE § 4", () => {
	const tmp = dossierTemp("code-existant");
	after(() => nettoyer(tmp));

	function preparer(reglages: (code: string) => string = c => c, { tests = true } = {}) {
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
		// Configuration : constantes, globales, #define, QSettings, environnement, ligne de commande, fichiers.
		ecrire("src/reglages.h", REGLAGES_H); ecrire("src/reglages.cpp", REGLAGES_CPP);
		ecrire("config/banc.ini", "; réglages du poste\n[serie]\nport=COM3\nvitesse=115200\n[reseau]\nhote=192.0.2.10\nmot_de_passe=pas-a-sortir\n");
		ecrire("config/affichage.json", JSON.stringify({ theme: "clair", courbes: { duree_s: 60, lissage: true } }));
		if (tests) {
		ecrire("tests/tst_fenetre.cpp", TEST_QT);
		ecrire("tests/runner/tst_export.h", "#pragma once\n#include <QtTest>\nclass TestExport : public QObject\n{\n    Q_OBJECT\nprivate slots:\n    void csv();\n    void vide_data();\n    void vide();\n};\n");
		ecrire("tests/runner/main.cpp", '#include "tst_export.h"\nint main(int argc, char **argv) { TestExport t; return QTest::qExec(&t, argc, argv); }\n');
		ecrire("tests/test_tampon.cpp", "#define BOOST_TEST_MODULE banc\n#include <boost/test/unit_test.hpp>\nBOOST_AUTO_TEST_SUITE(TamponCirculaire)\nBOOST_AUTO_TEST_CASE(debordement) { }\nBOOST_AUTO_TEST_CASE(vidage) { }\nBOOST_AUTO_TEST_SUITE_END()\n");
		ecrire("tests/qml/tst_tableau.qml", 'import QtTest 1.0\nTestCase {\n    name: "TableauQml"\n    function test_affichage() { }\n    function test_vide() { }\n}\n');
		ecrire("tests/ihm/suite_banc/tst_demarrage/test.py", 'def main():\n    startApplication("banc")\n');
		ecrire("tests/ihm/suite_banc/tst_arret/test.py", 'def main():\n    startApplication("banc")\n');
		ecrire("outils/test_conversion.py", "def test_csv():\n    pass\n\ndef aide():\n    pass\n");
		ecrire("tests/manuel/verif_capteurs.cpp", "int main() { return 0; }\n");
		ecrire("tests/test_capteurs.cpp", "#include <gtest/gtest.h>\nTEST(Capteurs, lecture_nominale) { Capteur1 c; }\nTEST_F(Capteurs, hors_plage) { }\nTEST(Journal, rotation) { }\n");
		ecrire("tests/scenarios_test.cpp", '#include <catch2/catch.hpp>\nTEST_CASE("une campagne complète, de bout en bout") { CapteurBase b; }\n');
		}
		ecrire("CMakeLists.txt", "cmake_minimum_required(VERSION 3.16)\nproject(banc)\n# find_package(Commente)\nfind_package(Qt6 REQUIRED COMPONENTS Core Widgets SerialPort)\nfind_package(Protobuf 3.21 REQUIRED)\npkg_check_modules(USB REQUIRED IMPORTED_TARGET libusb-1.0>=1.0)\nqt_add_executable(banc src/main.cpp)\noption(BANC_SIMULATION \"Construit sans matériel\" OFF)\nadd_compile_definitions(BANC_TRACE=1)\n" + (tests ? "add_test(NAME essai_capteurs COMMAND test_capteurs)\n" : "") + "add_library(capteurs STATIC src/capteurs/capteurbase.h)\ntarget_link_libraries(banc PRIVATE Qt6::Widgets Qt6::Positioning)\n");
		ecrire("banc.pro", "TEMPLATE = app\nTARGET = banc\nQT += core gui \\\n  network\ngreaterThan(QT_MAJOR_VERSION, 4): QT += widgets\nLIBS += -L/opt/x -lproj -lz\nDEFINES += BANC_QMAKE MODE_LABO=2\nCONFIG += c++17\n");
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

	test("six onglets lus dans le code ; build.js accepte ; poids sous 1 Mio avec 300 classes", () => {
		const { r, out, data } = exporter(preparer());
		assert.deepEqual(data.tabs.map((t: any) => t.id), ["ecrans", "fonctions", "classes", "tests", "configuration", "dependances"]);
		assert.equal(onglet(data, "ecrans").galerie, true, "Écrans en galerie : les captures passent devant");
		assert.match(r.stdout, /export OK : 6 onglets, .*3 écrans, 2 fonctions, 305 classes, 9 suites de tests, \d+ entrées de configuration/);
		assert.deepEqual(data.ui.fb.cats.map((c: string[]) => c[1]), ["Bug", "Évolution", "Question"], "sans nouvelle version : types de retour de l'ancien seulement");
		assert.match(data.subtitle, /^Carte du code · [0-9a-f]{7,}$/);
		const b = spawnSync(process.execPath, [path.join(RACINE, "site", "build.js"), out, "--check", "--no-notes"], { encoding: "utf8" });
		assert.equal(b.status, 0, b.stdout + b.stderr);
		assert.ok(fs.statSync(out).size < 1024 * 1024, "data.json : " + fs.statSync(out).size);
		assert.ok(!/onglet d'écrans s'affiche en galerie/.test(b.stdout + b.stderr), "en galerie : pas d'avertissement");
		// 07/12/2026 : un exporteur écrit avec une méthode d'avant la galerie ; build.js le dit à l'agent (avertissement).
		const vieux = path.join(path.dirname(out), "data-sans-galerie.json");
		fs.writeFileSync(vieux, JSON.stringify({ ...data, tabs: data.tabs.map((t: any) => t.id === "ecrans" ? { ...t, galerie: undefined, label: "Écrans" } : t) }));
		const v = spawnSync(process.execPath, [path.join(RACINE, "site", "build.js"), vieux, "--check", "--no-notes"], { encoding: "utf8" });
		assert.equal(v.status, 0, v.stdout + v.stderr);
		assert.match(v.stdout + v.stderr, /attention : onglet « Écrans » : un onglet d'écrans s'affiche en galerie \(« galerie: true »/);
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
		assert.deepEqual(onglet(data, "classes").sections.map((s: any) => s.title).slice(0, 4), ["src", "src/capteurs", "src/donnees", "src/ui"]);
		const noms = fiches(data, "classes").map((i: any) => i.id);
		for (const absent of ["Mode", "Interne", "Avant", "Genere", "UiGenere", "DansLeBuild", "Tierce", "DansLeSousModule", "TestFenetre", "Ui"]) assert.ok(!noms.includes(absent), absent);
		assert.ok(noms.includes("Tampon"));
		const brut = fs.readFileSync(out, "utf8");
		for (const secret of ["secret_de_calcul", "journaliser", "Détail qui ne doit pas sortir", "depots.interne.exemple", "git@", "pas-a-sortir", "192.0.2.", "dansLaMethode", "locale"]) assert.ok(!brut.includes(secret), secret);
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

	test("tests : qExec sans QTEST_MAIN, Boost.Test, Qt Quick Test, Squish, pytest ; déclarés dans la construction ; sans cadre reconnu", () => {
		const { data } = exporter(preparer());
		const ex = fiche(data, "tests", "TestExport");
		assert.equal(champ(ex, "Cadre"), "QTest"); assert.deepEqual(ex.list, ["csv", "vide"]);
		const b = fiche(data, "tests", "TamponCirculaire");
		assert.equal(champ(b, "Cadre"), "Boost.Test"); assert.deepEqual(b.list, ["debordement", "vidage"]);
		const q = fiche(data, "tests", "TableauQml");
		assert.equal(champ(q, "Cadre"), "Qt Quick Test"); assert.deepEqual(q.list, ["test_affichage", "test_vide"]);
		assert.ok(!fiches(data, "ecrans").some((e: any) => /tst_tableau/.test(e.id)), "un TestCase QML n'est pas un écran");
		const sq = fiche(data, "tests", "tests/ihm/suite_banc");
		assert.equal(champ(sq, "Cadre"), "Squish (tests d'interface)"); assert.equal(sq.subtitle, "tests/ihm/suite_banc");
		assert.ok(onglet(data, "tests").sections.some((s: any) => s.title === "tests/ihm"), "une suite Squish se range par son dossier"); assert.deepEqual([...sq.list].sort(), ["tst_arret", "tst_demarrage"]);
		const py = fiche(data, "tests", "outils/test_conversion");
		assert.equal(champ(py, "Cadre"), "pytest"); assert.deepEqual(py.list, ["test_csv"]);
		assert.equal(champ(fiche(data, "tests", "construction:essai_capteurs"), "Déclaré par"), "CTest (add_test)");
		const sc = fiche(data, "tests", "fichiers:tests/manuel");
		assert.deepEqual(sc.list, ["verif_capteurs.cpp"]);
		assert.ok(!fiches(data, "tests").some((i: any) => i.id === "fichiers:tests/runner" || i.id === "fichiers:tests/ihm/suite_banc/tst_arret"), "les fichiers d'une suite reconnue ne sont pas « sans cadre »");
	});

	test("tests : sans aucun test, l'onglet est là et dit ce qui a été cherché", () => {
		const { r, data } = exporter(preparer(c => c, { tests: false }));
		const t = onglet(data, "tests");
		assert.ok(t, "onglet Tests présent");
		const a = fiche(data, "tests", "aucun-test");
		assert.match(a.text, /QTest.*GoogleTest.*Boost\.Test.*Squish/);
		assert.match(r.stdout, /0 suites de tests \(aucune reconnue : voir l'onglet Tests\)/);
	});

	test("configuration : fichiers, QSettings, environnement, ligne de commande, construction, constantes, globales ; valeurs masquées", () => {
		const { data, out } = exporter(preparer());
		const c = onglet(data, "configuration");
		assert.deepEqual(c.sections.map((s: any) => s.id), ["fichiers", "reglages", "ligne-de-commande", "environnement", "construction", "constantes", "globales"]);
		const ini = fiche(data, "configuration", "fichier:config/banc.ini");
		assert.deepEqual(ini.table.rows, [["serie/port", "COM3"], ["serie/vitesse", "115200"], ["reseau/hote", "(masqué)"], ["reseau/mot_de_passe", "(masqué)"]]);
		assert.deepEqual(fiche(data, "configuration", "fichier:config/affichage.json").table.rows, [["theme", "clair"], ["courbes.duree_s", "60"], ["courbes.lissage", "true"]]);
		assert.deepEqual(fiche(data, "configuration", "reglages:serie").table.rows, [["serie/port", "3", "src/reglages.cpp", "—"]]);
		assert.deepEqual(fiche(data, "configuration", "reglages:affichage").table.rows, [["affichage/theme", "—", "—", "src/reglages.cpp"]]);
		assert.deepEqual(fiche(data, "configuration", "environnement").table.rows, [["BANC_DEBUG", "src/reglages.cpp"], ["BANC_DONNEES", "src/reglages.cpp"]]);
		assert.deepEqual(fiche(data, "configuration", "options").table.rows, [["-s, --simulation", "Lance sans matériel.", "src/reglages.cpp"]]);
		const cm = fiche(data, "configuration", "construction:CMakeLists.txt").table.rows;
		assert.ok(cm.some((r: string[]) => r[0] === "BANC_SIMULATION" && r[1] === "OFF" && r[3] === "Construit sans matériel"), JSON.stringify(cm));
		assert.ok(cm.some((r: string[]) => r[0] === "BANC_TRACE" && r[1] === "1"));
		const qm = fiche(data, "configuration", "construction:banc.pro").table.rows;
		assert.ok(qm.some((r: string[]) => r[0] === "MODE_LABO" && r[1] === "2") && qm.some((r: string[]) => r[0] === "c++17"), JSON.stringify(qm));
		const k = Object.fromEntries(fiche(data, "configuration", "constantes:src/reglages.h").table.rows.map((r: string[]) => [r[0], r.slice(1)]));
		assert.deepEqual(k.FREQUENCE_HZ, ["constexpr int", "50"]); assert.deepEqual(k.SEUIL_ALERTE, ["const double", "72.5"]);
		assert.deepEqual(k.MAX_CAPTEURS, ["static constexpr int", "300"]);
		assert.deepEqual(k.BANC_VERSION, ["#define", '"2.4.1"']); assert.deepEqual(k.DELAI_MAX_MS, ["#define", "2500"]);
		assert.equal(k.MOT_DE_PASSE_ADMIN[1], "(masqué)"); assert.equal(k.SERVEUR_PAR_DEFAUT[1], "(masqué)");
		for (const absent of ["REGLAGES_H", "CARRE", "nonStatique", "calcul", "calculer", "compteurGlobal", "instances"]) assert.ok(!(absent in k), absent);
		const lignes = (id: string) => Object.fromEntries(fiche(data, "configuration", id).table.rows.map((r: string[]) => [r[0], r.slice(1)]));
		const gc = lignes("globales:src/reglages.cpp"), gh = lignes("globales:src/reglages.h");
		assert.deepEqual(gc.compteurGlobal, ["int", "0", "tout le programme"]);
		assert.deepEqual(gc.dernierFichier, ["static QString", "—", "ce fichier (static)"]);
		assert.deepEqual(gh.compteurGlobal, ["extern int", "—", "déclarée (extern)"]);
		assert.deepEqual(gh.instances, ["static int", "—", "membre static d'une classe"]);
		assert.deepEqual(k.MOT_DE_PASSE_ADMIN[0], "static const char *");
		const g = { ...gh, ...gc };
		for (const absent of ["nonStatique", "locale", "port", "chemin", "simulation", "calcul", "FREQUENCE_HZ"]) assert.ok(!(absent in g), absent);
		assert.ok(fiche(data, "configuration", "globales:src/reglages.cpp").badges.some((b: any) => b.tone === "warn"));
		assert.match(c.intro, /masquée/);
		assert.equal(spawnSync(process.execPath, [path.join(RACINE, "site", "build.js"), out, "--check", "--no-notes"], { encoding: "utf8" }).status, 0);
	});

	test("configuration avec VALEURS = false : les noms seuls", () => {
		const { out, data } = exporter(preparer(c => c.replace("const VALEURS = true;", "const VALEURS = false;")));
		const brut = fs.readFileSync(out, "utf8");
		for (const v of ["COM3", "115200", "72.5", "2.4.1"]) assert.ok(!brut.includes(v), v);
		assert.ok(fiche(data, "configuration", "constantes:src/reglages.h").table.rows.every((r: string[]) => r[2] === "—"));
		assert.match(onglet(data, "configuration").intro, /noms seuls/);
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
		assert.match(quatre, /\*\*Tests\*\*, toujours présent/); assert.match(quatre, /\*\*Configuration\*\* :/); assert.match(quatre, /ce masquage ne protège pas tout/);
		assert.match(quatre, /\*\*Écrans\*\*, en galerie/);
		assert.match(quatre, /« Bug », « Évolution », « Question » pour l'ancien/);
		assert.match(quatre, /ne veut pas dire « à retirer de l'ancien »/);
		assert.doesNotMatch(METHODE, /reprendre ou réécrire|Garder tel quel/);
		assert.match(quatre, /exporteurs\.md`, « Code existant/);
		const zero = METHODE.slice(METHODE.indexOf("## 0. Mise en place"), METHODE.indexOf("## 1. Principes"));
		assert.match(zero, /Seule question permise : le chemin d'un logiciel à lancer[^\n]*s'il continue d'évoluer et si une nouvelle version se développe à côté/);
		assert.match(EXPORTEURS, /non vérifié ici/);
	});
});
