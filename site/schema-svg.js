// Schéma d'une fiche (07/12/2026) : des nœuds et des liens écrits par l'exporteur (items[].schema), dessinés par
// build.js en une image SVG (URI data:), placée dans « image » de la fiche. Dans un onglet en galerie, le schéma
// s'agrandit au clic et un clic sur l'image pose un retour à cet endroit, comme une capture d'écran.
//
// validerSchema(s, ou) -> [erreurs]      dessinerSchema(s) -> texte SVG
//   s = { noeuds: [{ id, label, groupe?, note? }], liens: [{ de, vers, poids?, sorte?, texte? }] }
//   Disposition en couches, de haut en bas : un lien va de ce qui utilise (en haut) vers ce qui est utilisé. Les
//   liens qui ferment une boucle (dépendance circulaire) sont tracés en pointillé, d'une autre couleur. Couleur par
//   groupe, trait par sorte, épaisseur selon le poids ; légende en bas. Une couche trop large passe sur plusieurs
//   rangées (1240 px, ou davantage pour garder des proportions d'écran). Aucune donnée n'entre dans le SVG sans échappement ; le SVG, servi comme image, ne lance rien.
// Sans dépendance (CommonJS, comme changements.js).
"use strict";
const { tr } = require("./langue.js");

const MAX_NOEUDS = 80, MAX_LIENS = 400, MAX_TEXTE = 60;
const texte = v => typeof v === "string" && v.trim().length > 0;

function validerSchema(s, ou) {
	const e = [];
	if (!s || typeof s !== "object" || Array.isArray(s)) return [tr`${ou} : schema doit être un objet { noeuds, liens }`];
	if (!Array.isArray(s.noeuds) || !s.noeuds.length) e.push(tr`${ou} : schema.noeuds doit être une liste non vide`);
	else if (s.noeuds.length > MAX_NOEUDS) e.push(tr`${ou} : schema.noeuds : ${s.noeuds.length} nœuds, ${MAX_NOEUDS} au plus (regrouper, ou un schéma par partie)`);
	if (s.liens !== undefined && !Array.isArray(s.liens)) e.push(tr`${ou} : schema.liens doit être une liste`);
	else if ((s.liens || []).length > MAX_LIENS) e.push(tr`${ou} : schema.liens : ${s.liens.length} liens, ${MAX_LIENS} au plus`);
	if (e.length) return e;
	const ids = new Set();
	for (const [i, n] of s.noeuds.entries()) {
		const w = tr`${ou} : schema.noeuds[${i}]`;
		if (!n || typeof n !== "object" || !texte(n.id) || n.id.length > 200) { e.push(tr`${w} : id (texte) attendu`); continue; }
		if (ids.has(n.id)) e.push(tr`${w} : id « ${n.id} » en double`);
		ids.add(n.id);
		if (!texte(n.label) || n.label.length > MAX_TEXTE) e.push(tr`${w} (${n.id}) : label attendu, ${MAX_TEXTE} caractères au plus`);
		for (const k of ["groupe", "note"]) if (n[k] !== undefined && (typeof n[k] !== "string" || n[k].length > MAX_TEXTE)) e.push(tr`${w} (${n.id}) : ${k} : texte de ${MAX_TEXTE} caractères au plus`);
	}
	for (const [i, l] of (s.liens || []).entries()) {
		const w = tr`${ou} : schema.liens[${i}]`;
		if (!l || typeof l !== "object") { e.push(tr`${w} : objet { de, vers } attendu`); continue; }
		for (const k of ["de", "vers"]) if (!ids.has(l[k])) e.push(tr`${w} : ${k} « ${String(l[k]).slice(0, 60)} » n'est pas un nœud du schéma`);
		if (l.poids !== undefined && !(typeof l.poids === "number" && l.poids > 0 && Number.isFinite(l.poids))) e.push(tr`${w} : poids : nombre positif attendu`);
		if (l.sorte !== undefined && (typeof l.sorte !== "string" || l.sorte.length > MAX_TEXTE)) e.push(tr`${w} : sorte : texte de ${MAX_TEXTE} caractères au plus`);
		if (l.texte !== undefined && (typeof l.texte !== "string" || l.texte.length > MAX_TEXTE)) e.push(tr`${w} : texte : ${MAX_TEXTE} caractères au plus`);
	}
	return e;
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const coupe = (s, n) => s.length > n ? s.slice(0, n - 1) + "…" : s;
// Couleurs des groupes (fond, bord) en clair et en sombre ; au-delà de 8 groupes, elles reviennent.
const CLAIR = [["#dbeafe", "#2563eb"], ["#dcfce7", "#16a34a"], ["#fef3c7", "#b45309"], ["#fce7f3", "#be185d"], ["#ede9fe", "#6d28d9"], ["#cffafe", "#0e7490"], ["#fee2e2", "#b91c1c"], ["#e5e7eb", "#4b5563"]];
const SOMBRE = [["#1e3a5f", "#93c5fd"], ["#14402a", "#86efac"], ["#45330c", "#fcd34d"], ["#4a1530", "#f9a8d4"], ["#2e1f5c", "#c4b5fd"], ["#0f3a44", "#67e8f9"], ["#4a1616", "#fca5a5"], ["#2b2f36", "#d1d5db"]];
const TIRETS = ["", "7 4", "2 3", "10 3 2 3"];

// Cadre commun des images : styles clair et sombre, pointes de flèche, fond. Aussi pour les séquences de pages-rendu.js.
const css = (pal, fond, txt, trait, boucle, bande) => `.f{fill:${fond}}.t{fill:${txt}}.l{stroke:${trait};fill:none}.a{fill:${trait}}.c{stroke:${boucle};fill:none}.ac{fill:${boucle}}.p{fill:${txt};font-size:11px}.v{stroke:${trait};stroke-dasharray:2 4;opacity:.6}.b{fill:${bande};stroke:${trait};stroke-opacity:.35}` +
	pal.map(([f, b], k) => `.g${k}{fill:${f};stroke:${b}}`).join("");
function cadreSvg(L, H, contenu) {
	return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(L)}" height="${Math.round(H)}" viewBox="0 0 ${Math.round(L)} ${Math.round(H)}" font-family="system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" font-size="13">` +
		`<style>${css(CLAIR, "#ffffff", "#111827", "#6b7280", "#dc2626", "#f3f4f8")}@media (prefers-color-scheme: dark){${css(SOMBRE, "#111827", "#f3f4f6", "#9ca3af", "#f87171", "#1a2133")}}</style>` +
		`<defs><marker id="m" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="a" d="M0 0L10 5L0 10z"/></marker>` +
		`<marker id="mc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="ac" d="M0 0L10 5L0 10z"/></marker></defs>` +
		`<rect class="f" width="100%" height="100%"/>${contenu}</svg>`;
}

// o.flux : un enchaînement d'étapes (schéma d'une page rédigée) ; un retour en arrière y est normal, pas une dépendance circulaire.
function dessinerSchema(s, { flux = false } = {}) {
	const noeuds = s.noeuds.map((n, i) => ({ ...n, i })), par = new Map(noeuds.map(n => [n.id, n]));
	// Liens : fusion des doublons (poids additionnés), boucles sur soi ignorées.
	const fusion = new Map();
	for (const l of s.liens || []) {
		if (l.de === l.vers) continue;
		const k = `${l.de}\u0000${l.vers}\u0000${l.sorte || ""}\u0000${l.texte || ""}`;
		const x = fusion.get(k) || { de: l.de, vers: l.vers, sorte: l.sorte || "", texte: l.texte || "", pointille: !!l.pointille, poids: 0 };
		x.poids += typeof l.poids === "number" ? l.poids : 1; fusion.set(k, x);
	}
	const liens = [...fusion.values()];
	const succ = new Map(noeuds.map(n => [n.id, []]));
	for (const l of liens) succ.get(l.de).push(l.vers);
	// Boucles : parcours en profondeur, en partant des nœuds que rien n'utilise ; un lien vers un nœud en cours de
	// visite ferme une boucle : il est retourné pour la disposition et tracé en pointillé. Un enchaînement sans début net
	// part de la première étape écrite.
	const entrants = new Map(noeuds.map(n => [n.id, 0]));
	for (const l of liens) entrants.set(l.vers, entrants.get(l.vers) + 1);
	const etat = new Map(), retour = new Set();
	const visiter = u => { etat.set(u, 1); for (const v of succ.get(u)) { if (etat.get(v) === 1) retour.add(u + "\u0000" + v); else if (!etat.get(v)) visiter(v); } etat.set(u, 2); };
	for (const n of [...noeuds].sort((a, b) => (flux ? !!entrants.get(a.id) - !!entrants.get(b.id) : entrants.get(a.id) - entrants.get(b.id)) || a.i - b.i)) if (!etat.get(n.id)) visiter(n.id);
	const dag = liens.map(l => retour.has(l.de + "\u0000" + l.vers) ? { de: l.vers, vers: l.de } : { de: l.de, vers: l.vers });
	// Couches : chemin le plus long depuis le haut (ordre topologique).
	const couche = new Map(noeuds.map(n => [n.id, 0])), degre = new Map(noeuds.map(n => [n.id, 0])), sorties = new Map(noeuds.map(n => [n.id, []]));
	for (const l of dag) { degre.set(l.vers, degre.get(l.vers) + 1); sorties.get(l.de).push(l.vers); }
	const file = noeuds.filter(n => !degre.get(n.id)).map(n => n.id);
	while (file.length) { const u = file.shift(); for (const v of sorties.get(u)) { couche.set(v, Math.max(couche.get(v), couche.get(u) + 1)); degre.set(v, degre.get(v) - 1); if (!degre.get(v)) file.push(v); } }
	const nbCouches = Math.max(0, ...couche.values()) + 1;
	// Enchaînement : un lien qui saute des couches garde un passage dans chacune (nœud fictif), au lieu de filer derrière
	// une boîte. Pas pour un schéma d'imports, où des centaines de liens l'élargiraient sans fin.
	const passages = [];
	let voies = dag;
	if (flux) {
		voies = [];
		dag.forEach((l, k) => {
			let de = l.de; liens[k].par = [];
			for (let c = couche.get(l.de) + 1; c < couche.get(l.vers); c++) { const p = { id: `\u0000${k}:${c}`, label: "", fictif: true, w: 14, h: 34 }; couche.set(p.id, c); passages.push(p); liens[k].par.push(p); voies.push({ de, vers: p.id }); de = p.id; }
			voies.push({ de, vers: l.vers });
		});
	}
	const couches = Array.from({ length: nbCouches }, (_, c) => [...noeuds, ...passages].filter(n => couche.get(n.id) === c).sort((a, b) => String(a.groupe || "").localeCompare(String(b.groupe || "")) || a.label.localeCompare(b.label)));
	// Ordre dans chaque couche : barycentre des voisins de la couche d'au-dessus, puis d'en dessous (4 passes).
	const pos = new Map();
	const noter = () => couches.forEach(c => c.forEach((n, k) => pos.set(n.id, k)));
	noter();
	const voisins = (id, haut) => voies.filter(l => haut ? l.vers === id : l.de === id).map(l => pos.get(haut ? l.de : l.vers));
	for (let p = 0; p < 4; p++) {
		const haut = p % 2 === 0;
		for (const c of haut ? couches.slice(1) : couches.slice(0, -1).reverse()) {
			const b = new Map(c.map(n => { const v = voisins(n.id, haut); return [n.id, v.length ? v.reduce((a, x) => a + x, 0) / v.length : pos.get(n.id)]; }));
			c.sort((x, y) => b.get(x.id) - b.get(y.id));
			noter();
		}
	}
	// Tailles et places : une couche plus large que LARGEUR_MAX se range sur plusieurs rangées (le schéma reste lisible
	// une fois réduit à la largeur d'un écran).
	const groupes = [...new Set(noeuds.map(n => n.groupe || ""))];
	const sortes = [...new Set(liens.map(l => l.sorte))];
	for (const n of noeuds) {
		n.lbl = coupe(n.label, 34); n.nt = n.note ? coupe(n.note, 40) : "";
		n.w = Math.min(280, Math.max(96, Math.round(7.2 * Math.max(n.lbl.length, n.nt.length * 0.85)) + 28)); n.h = n.nt ? 48 : 34;
		n.g = groupes.indexOf(n.groupe || "") % CLAIR.length;
	}
	const ECART_X = 22, ECART_Y = flux && liens.some(l => l.texte) ? 84 : 64, MARGE = 24;   // place des textes, hors des pointes de flèche
	// Largeur des rangées : 1240 px, ou plus quand il y a beaucoup de nœuds, pour que le schéma garde à peu près les
	// proportions d'un écran (16:10) au lieu de s'allonger en hauteur et d'être réduit jusqu'à l'illisible.
	const LARGEUR_MAX = Math.round(Math.max(1240, Math.sqrt(1.6 * (48 + ECART_Y) * noeuds.reduce((a, n) => a + n.w + ECART_X, 0))));
	const rangees = [];
	for (const c of couches) { let r = [], l = 0; for (const n of c) { if (r.length && l + ECART_X + n.w > LARGEUR_MAX) { rangees.push(r); r = []; l = 0; } l += (r.length ? ECART_X : 0) + n.w; r.push(n); } if (r.length) rangees.push(r); }
	const largeurs = rangees.map(r => r.reduce((a, n) => a + n.w, 0) + ECART_X * (r.length - 1));
	const L = Math.max(320, ...largeurs) + 2 * MARGE;
	let y = MARGE;
	rangees.forEach((r, k) => {
		const h = Math.max(...r.map(n => n.h));
		let x = MARGE + (L - 2 * MARGE - largeurs[k]) / 2;
		for (const n of r) { n.x = x; n.y = y + (h - n.h) / 2; x += n.w + ECART_X; }
		y += h + ECART_Y;
	});
	// Légende : groupes, sortes de liens, boucle.
	const legende = [
		...(groupes.length > 1 ? groupes : []).filter(g => g).map((g, k) => ({ g: groupes.indexOf(g) % CLAIR.length, t: coupe(g, 30) })),
		...(sortes.length > 1 || sortes[0] ? sortes.map((so, k) => ({ trait: TIRETS[k % TIRETS.length], t: coupe(so || "lien", 30) })) : []),
		...(retour.size && !flux ? [{ boucle: true, t: tr("dépendance circulaire") }] : []),
	];
	// Légende sur autant de lignes qu'il faut, sous le schéma.
	let lx = MARGE, ly = 0;
	for (const e of legende) {
		e.dx = e.g !== undefined ? 20 : 28; e.larg = e.dx + Math.round(6.8 * e.t.length) + 22;
		if (lx > MARGE && lx + e.larg > L - MARGE) { lx = MARGE; ly++; }
		e.x = lx; e.ligne = ly; lx += e.larg;
	}
	const hautLegende = legende.length ? 10 + 22 * (ly + 1) : 0;
	const H = y - ECART_Y + MARGE + hautLegende;
	const o = [];
	const textes = [];
	const max = Math.max(1, ...liens.map(l => l.poids));
	for (const l of liens) {
		const a = par.get(l.de), b = par.get(l.vers), inverse = retour.has(l.de + "\u0000" + l.vers), boucle = inverse && !flux;
		const bas = b.y >= a.y + a.h;   // vers une rangée plus basse : du bas de a au haut de b ; sinon l'inverse
		// Un lien de boucle, décalé : il ne recouvre pas le lien en sens inverse. Dans un enchaînement, aller et retour ont
		// chacun leur côté, pour que leurs textes tiennent côte à côte.
		const allerRetour = flux && liens.some(x => x.de === l.vers && x.vers === l.de), dx = allerRetour ? (inverse ? 1 : -1) * Math.min(a.w, b.w) / 4 : inverse ? 10 : 0;
		const x1 = a.x + a.w / 2 + dx, y1 = bas ? a.y + a.h : a.y, x2 = b.x + b.w / 2 + dx, y2 = bas ? b.y : b.y + b.h;
		const ep = (1 + 2.5 * Math.log(l.poids) / Math.log(max + 1)).toFixed(2);
		const tirets = boucle || l.pointille ? "6 4" : TIRETS[sortes.indexOf(l.sorte) % TIRETS.length];
		// Par les passages, de haut en bas (de bas en haut pour un retour) : une courbe entre deux couches, un trait droit dans une couche.
		let d = `M${x1.toFixed(1)} ${y1.toFixed(1)}`, px = x1, py = y1, milieu = null;
		const courbe = (x, y) => { const e = (y - py) / 2; milieu ||= [(px + x) / 2, (py + y) / 2, px, py, x, y]; d += `C${px.toFixed(1)} ${(py + e).toFixed(1)} ${x.toFixed(1)} ${(y - e).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; px = x; py = y; };
		for (const p of inverse ? [...(l.par || [])].reverse() : l.par || []) { const x = p.x + p.w / 2; courbe(x, bas ? p.y : p.y + p.h); py = bas ? p.y + p.h : p.y; d += `V${py.toFixed(1)}`; }
		courbe(x2, y2);
		o.push(`<path class="${boucle ? "c" : "l"}" stroke-width="${ep}"${tirets ? ` stroke-dasharray="${tirets}"` : ""} marker-end="url(#${boucle ? "mc" : "m"})" d="${d}"/>`);
		if (l.texte) { const cote = allerRetour ? (inverse ? 12 : -12) : inverse ? 14 : 0; textes.push([l.texte, milieu[0] + cote, milieu[1], u => [milieu[2] + (milieu[4] - milieu[2]) * (3 * u * u - 2 * u ** 3) + cote, milieu[3] + (milieu[5] - milieu[3]) * (1.5 * u * (1 - u) + u ** 3)]]); }
		else if (l.poids > 1) o.push(`<text class="p" x="${(milieu[0] + 4).toFixed(1)}" y="${milieu[1].toFixed(1)}">${esc(String(Math.round(l.poids * 100) / 100))}</text>`);
	}
	// Texte d'un lien, sur un fond, par-dessus les traits. Place prise : il glisse le long de sa flèche, sinon il descend.
	const poses = [];
	for (const [v, x0, y, sur] of textes) {
		const c = coupe(v, 40), w = Math.round(6.4 * c.length) + 10; let x = x0, yy = y;
		const pris = (a, b) => poses.some(p => Math.abs(p[1] - b) < 16 && Math.abs(p[0] - a) < (p[2] + w) / 2);
		if (flux && pris(x, yy)) for (const u of [0.38, 0.62, 0.28, 0.72]) { const [a, b] = sur(u); if (!pris(a, b)) { x = a; yy = b; break; } }
		while (pris(x, yy)) yy += 17;
		poses.push([x, yy, w]);
		o.push(`<rect class="f" x="${(x - w / 2).toFixed(1)}" y="${(yy - 8).toFixed(1)}" width="${w}" height="16" rx="3"/><text class="p" x="${x.toFixed(1)}" y="${(yy + 4).toFixed(1)}" text-anchor="middle">${esc(c)}</text>`);
	}
	for (const n of noeuds) {
		o.push(`<rect class="g${n.g}" x="${n.x.toFixed(1)}" y="${n.y.toFixed(1)}" width="${n.w}" height="${n.h}" rx="6" stroke-width="1.5"/>`);
		o.push(`<text class="t" x="${(n.x + n.w / 2).toFixed(1)}" y="${(n.y + (n.nt ? 20 : 22)).toFixed(1)}" text-anchor="middle" font-weight="600">${esc(n.lbl)}</text>`);
		if (n.nt) o.push(`<text class="p" x="${(n.x + n.w / 2).toFixed(1)}" y="${(n.y + 37).toFixed(1)}" text-anchor="middle">${esc(n.nt)}</text>`);
	}
	const y0 = H - hautLegende + 22;
	for (const e of legende) {
		const x = e.x, yl = y0 + 22 * e.ligne;
		if (e.g !== undefined) o.push(`<rect class="g${e.g}" x="${x}" y="${yl - 9}" width="14" height="12" rx="3"/>`);
		else o.push(`<path class="${e.boucle ? "c" : "l"}" stroke-width="2"${e.boucle ? ` stroke-dasharray="6 4"` : e.trait ? ` stroke-dasharray="${e.trait}"` : ""} d="M${x} ${yl - 3}H${x + 22}"/>`);
		o.push(`<text class="t" x="${x + e.dx}" y="${yl + 1}" font-size="12">${esc(e.t)}</text>`);
	}
	return cadreSvg(L, H, o.join(""));
}

const enImage = svg => "data:image/svg+xml;base64," + Buffer.from(svg, "utf8").toString("base64");
const imageSchema = (s, o) => enImage(dessinerSchema(s, o)), svgImage = (L, H, contenu) => enImage(cadreSvg(L, H, contenu));

module.exports = { validerSchema, dessinerSchema, imageSchema, svgImage, COULEURS: CLAIR.length, MAX_NOEUDS, MAX_LIENS };
