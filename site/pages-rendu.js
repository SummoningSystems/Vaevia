// Pages rédigées du Wiki (pages.js) : mise en page HTML, au moment où build.js écrit la page. Le HTML ne vient que
// d'ici : chaque texte du projet y entre échappé, aucune balise du Markdown n'est reprise. Les mots de l'interface
// (« Contradiction »…) sont posés par le gabarit, dans la langue du lecteur (attribut data-pg-mot).
//
// rendrePage(page, { ancre, lienPage, lienFiche, images, etats }) -> { html, plan, avertissements }
//   ancre : l'ancre de la page (« guide--sessions ») ; lienPage(sorte, cible, section) -> ancre ou null ;
//   lienFiche(cible, ligne) -> ancre vérifiée, ou null (le texte reste, sans lien) ; images : { chemin: URI data: } ; etats : Map ref de source -> état.
// Schémas : blocs ```mermaid. Seules les formes courantes sont lues (flowchart ou graph, sequenceDiagram), dessinées ici
// en SVG, sans dépendance ; une ligne non comprise laisse le bloc en texte, avec un avertissement.
"use strict";
const { slug } = require("./valider-notes.js");
const { validerSchema, imageSchema, svgImage, COULEURS } = require("./schema-svg.js");
const { texteNu } = require("./pages.js");
const { tr } = require("./langue.js");

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const IMAGE = /^data:image\/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

function rendrePage(page, o) {
	const avertissements = [], rang = new Map(page.sources.map((s, i) => [s.ref, i + 1]));
	const warn = (ligne, m) => avertissements.push({ page: page.id, ligne, message: m });
	let schemas = 0;
	const ligneHtml = (l, n) => l.map(x => {
		switch (x.t) {
			case "code": return `<code>${esc(x.v)}</code>`;
			case "gras": return `<strong>${ligneHtml(x.enfants, n)}</strong>`;
			case "ital": return `<em>${ligneHtml(x.enfants, n)}</em>`;
			case "src": return x.sources.filter(s => s.s).map(s => {
				const k = rang.get(s.s.ref), e = o.etats && o.etats.get(s.s.ref);
				return `<sup class="pg-src${e === "changee" || e === "absente" ? " perimee" : ""}"><a href="#${esc(o.ancre)}--source-${k}" data-pg-src="${k}" title="${esc(s.s.ref)}">${k}</a></sup>`;
			}).join("");
			case "img": {
				const u = IMAGE.test(x.href) ? x.href : o.images && Object.hasOwn(o.images, x.href) && IMAGE.test(o.images[x.href]) ? o.images[x.href] : "";
				if (!u) { warn(n, tr`image « ${x.href.slice(0, 80)} » introuvable ou trop lourde : son texte la remplace`); return `<em>${esc(x.alt || x.href)}</em>`; }
				return `<button type="button" class="zoom pg-image" data-zoom="${esc(o.ancre)}~${++schemas}" data-zoom-nom="${esc(x.alt || page.titre)}"><img src="${esc(u)}" alt="${esc(x.alt)}" loading="lazy"></button>`;
			}
			case "wiki": {
				const [c, s] = x.cible.split("#"), a = o.lienPage("sujet", c.trim(), s || ""), t = x.v.includes("#") && x.v === x.cible ? c : x.v;
				return a ? `<a href="#${esc(a)}" data-nav="${esc(a)}">${esc(t)}</a>` : `<span class="pg-a-ecrire" data-pg-titre="aEcrire">${esc(t)}</span>`;
			}
			case "lien": {
				const h = x.href, t = ligneHtml(x.enfants, n), m = h.match(/^(?:\.\/)?([^/#?]+)\.md(?:#(.*))?$/);
				if (m) { const a = o.lienPage("page", m[1], m[2] || ""); return a ? `<a href="#${esc(a)}" data-nav="${esc(a)}">${t}</a>` : t; }
				if (h.startsWith("#")) { const a = page.sections.some(s => s.id === h.slice(1)) ? `${o.ancre}--${h.slice(1)}` : o.lienFiche(h.slice(1), n); return a ? `<a href="#${esc(a)}" data-nav="${esc(a)}">${t}</a>` : t; }
				if (/^https:\/\//.test(h)) return `<a href="${esc(h)}" target="_blank" rel="noopener">${t}</a>`;
				return t;
			}
			default: return esc(x.v);
		}
	}).join("");
	const blocHtml = b => {
		switch (b.t) {
			// Titres : ## devient h3 (h1 est le Wiki, h2 la page). Une partie (##, ###) a son ancre et son bouton de retour.
			case "titre": { const n = Math.min(6, Math.max(3, b.n + 1)), a = `${o.ancre}--${b.id}`, t = texteNu(b.l).trim(); return `<h${n} id="${esc(a)}">${ligneHtml(b.l, b.ligne)}${b.n <= 3 ? `<button type="button" class="pg-fb" data-fb-field="${esc(t.slice(0, 200))}" data-fb-valeur="" data-pg-nom="${esc(t)}" hidden>✎</button>` : ""}</h${n}>`; }
			case "para": return `<p>${ligneHtml(b.l, b.ligne)}</p>`;
			case "trait": return "<hr>";
			case "citation": return `<blockquote>${b.blocs.map(blocHtml).join("")}</blockquote>`;
			case "liste": { const g = b.ordonnee ? "ol" : "ul"; return `<${g}>${b.items.map(it => `<li>${it.length && it[0].t === "para" ? ligneHtml(it[0].l, it[0].ligne) + it.slice(1).map(blocHtml).join("") : it.map(blocHtml).join("")}</li>`).join("")}</${g}>`; }
			case "table": return `<div class="tbl"><table><thead><tr>${b.head.map(c => `<th scope="col">${ligneHtml(c, b.ligne)}</th>`).join("")}</tr></thead><tbody>${b.rows.map(r => `<tr>${r.map(c => `<td>${ligneHtml(c, b.ligne)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
			case "encadre": {
				const v = b.sorte === "note" ? "" : `guide:${page.id}:${b.id}`, a = v && `a-valider--${slug(v)}`;
				return `<div class="pg-encadre ${b.sorte}"${b.id && v ? ` id="${esc(o.ancre)}--${esc(b.sorte)}-${esc(b.id)}"` : ""}><p class="pg-mot"><span data-pg-mot="${b.sorte}"></span>${v && o.aValider ? ` <a href="#${esc(a)}" data-nav="${esc(a)}" data-pg-mot="repondre"></a>` : ""}</p>${b.blocs.map(blocHtml).join("")}</div>`;
			}
			case "code": {
				if (b.lang === "mermaid") {
					let r; try { r = schemaMermaid(b.v); } catch (e) { r = { erreur: e.message }; }
					if (r.image) return `<figure class="pg-schema"><button type="button" class="zoom" data-zoom="${esc(o.ancre)}~${++schemas}" data-zoom-nom="${esc(page.titre)}"><img src="${r.image}" alt="${esc(r.texte)}" loading="lazy"></button></figure>`;
					warn(b.ligne, tr`schéma non dessiné, laissé en texte : ${r.erreur}`);
				}
				return `<pre tabindex="0"><code>${esc(b.v)}</code></pre>`;
			}
		}
		return "";
	};
	return { html: page.blocs.map(blocHtml).join(""), plan: page.sections.filter(s => s.n === 2).map(s => [s.titre, `${o.ancre}--${s.id}`]), avertissements };
}

// --- Schémas Mermaid ----------------------------------------------------------------------------------------------------
function schemaMermaid(source) {
	const lignes = source.split("\n").map(l => l.replace(/%%.*$/, "").trim()).filter(Boolean);
	const tete = lignes.shift() || "";
	if (/^(flowchart|graph)\b/.test(tete)) return schemaFlux(lignes);
	if (/^sequenceDiagram\b/.test(tete)) return schemaSequence(lignes);
	return { erreur: tr`« ${tete.slice(0, 40)} » : flowchart ou sequenceDiagram attendu` };
}
const nettoyer = t => t.trim().replace(/^"(.*)"$/s, "$1").replace(/#quot;/g, '"').trim();
const court = (t, n) => t.length > n ? t.slice(0, n - 1) + "…" : t;
// Formes d'un nœud : A[texte], A(texte), A([texte]), A[(texte)], A((texte)), A{texte}, A{{texte}}, A[[texte]], A>texte].
const NOEUD = /^([\p{L}\p{N}_][\p{L}\p{N}_.-]*?)(?=$|[\s[({>&;]|--|-\.|==|:::)(?:(\[\[|\[\(|\[|\(\[|\(\(|\(|\{\{|\{|>)("(?:[^"]*)"|[^\])}]*)(?:\]\]|\)\]|\]\)|\)\)|\}\}|\]|\)|\}))?(?::::[\w-]+)?/u;
const FLECHE = /^\s*(<?(?:--+|==+|-\.+-?)[>xo-]?)\s*(?:\|([^|]*)\|)?\s*/, FLECHE_TEXTE = /^\s*(--|==|-\.)\s+([^->|=][^>|]*?)\s*(--+>|==+>|\.-+>|---+)\s*/;
function schemaFlux(lignes) {
	const noeuds = new Map(), liens = [], pile = [];
	const noeud = m => {
		let n = noeuds.get(m[1]);
		if (!n) noeuds.set(m[1], n = { id: m[1], label: m[1] });
		if (m[3] !== undefined && m[3] !== "") { const [a, ...b] = nettoyer(m[3]).split(/<br\s*\/?>/i).map(x => x.trim()).filter(Boolean); n.label = court(a || m[1], 60); if (b.length) n.note = court(b.join(" "), 60); }
		if (pile.length && !n.groupe) n.groupe = court(pile.at(-1), 60);
		return n.id;
	};
	for (const brute of lignes) for (let l of brute.split(";").map(x => x.trim()).filter(Boolean)) {
		let m;
		if (/^(style|classDef|class|linkStyle|click|direction)\b/.test(l)) continue;
		if ((m = l.match(/^subgraph\s+(?:[\w-]+\s*\[(.*)\]|(.*))$/))) { pile.push(nettoyer(m[1] ?? m[2])); continue; }
		if (l === "end") { pile.pop(); continue; }
		const debut = l;
		const groupe = () => { const ids = []; for (;;) { const x = l.match(NOEUD); if (!x || !x[0]) return ids.length ? ids : null; ids.push(noeud(x)); l = l.slice(x[0].length); const e = l.match(/^\s*&\s*/); if (!e) return ids; l = l.slice(e[0].length); } };
		let de = groupe();
		if (!de) return { erreur: tr`ligne non comprise « ${debut.slice(0, 60)} »` };
		while (l.trim()) {
			let texte = "", trait, x = l.match(FLECHE_TEXTE);
			if (x) { trait = x[1]; texte = x[2]; } else { x = l.match(FLECHE); if (!x) return { erreur: tr`ligne non comprise « ${debut.slice(0, 60)} »` }; trait = x[1]; texte = x[2] || ""; }
			l = l.slice(x[0].length);
			const vers = groupe();
			if (!vers) return { erreur: tr`ligne non comprise « ${debut.slice(0, 60)} »` };
			for (const a of de) for (const b of vers) liens.push({ de: a, vers: b, ...(texte ? { texte: court(nettoyer(texte), 60) } : {}), ...(/\./.test(trait) ? { pointille: true } : {}) });
			de = vers;
		}
	}
	const s = { noeuds: [...noeuds.values()], liens };
	const e = validerSchema(s, "mermaid");
	if (e.length) return { erreur: e[0] };
	const nom = new Map(s.noeuds.map(n => [n.id, n.label]));
	return { image: imageSchema(s, { flux: true }), texte: (liens.length ? liens.slice(0, 30).map(x => `${nom.get(x.de)} → ${nom.get(x.vers)}${x.texte ? ` (${x.texte})` : ""}`) : [...nom.values()]).join(" ; ") };
}

// Séquence : participants en colonnes, messages de haut en bas, notes, et blocs loop / alt / opt en bandes titrées.
function schemaSequence(lignes) {
	const acteurs = new Map(), pas = [];
	const acteur = (id, nom) => { id = id.trim(); if (!acteurs.has(id)) acteurs.set(id, nom || id); else if (nom) acteurs.set(id, nom); return id; };
	let blocs = 0;
	for (const l of lignes) {
		let m;
		if (/^(autonumber|activate|deactivate|box|title)\b/.test(l)) { if (/^box\b/.test(l)) blocs++; if (/^box\b/.test(l)) pas.push({ t: "ouvre", muet: true }); continue; }
		if ((m = l.match(/^(?:create\s+)?(?:participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/))) { acteur(m[1], m[2] && nettoyer(m[2]).replace(/<br\s*\/?>/gi, " ")); continue; }
		if ((m = l.match(/^note\s+(over|left of|right of)\s+([^:]+):\s*(.*)$/i))) { pas.push({ t: "note", ou: m[2].split(",").map(x => acteur(x)), cote: m[1].toLowerCase(), v: m[3].replace(/<br\s*\/?>/gi, " ") }); continue; }
		if ((m = l.match(/^(loop|alt|opt|par|critical|break|rect)\b\s*(.*)$/))) { blocs++; pas.push({ t: "ouvre", v: m[1] === "rect" ? "" : m[2], sorte: m[1], muet: m[1] === "rect" }); continue; }
		if ((m = l.match(/^(else|and|option)\b\s*(.*)$/))) { pas.push({ t: "sinon", v: m[2] }); continue; }
		if (l === "end") { if (blocs) { blocs--; pas.push({ t: "ferme" }); } continue; }
		if ((m = l.match(/^(.+?)\s*(<<-->>|<<->>|-->>|->>|--x|-x|--\)|-\)|-->|->)\s*[+-]?\s*([^:]+?)\s*:\s*(.*)$/))) { pas.push({ t: "msg", de: acteur(m[1]), vers: acteur(m[3]), v: m[4].replace(/<br\s*\/?>/gi, " "), pointille: m[2].startsWith("--"), echec: /x$/.test(m[2]) }); continue; }
		return { erreur: tr`ligne non comprise « ${l.slice(0, 60)} »` };
	}
	if (!acteurs.size || acteurs.size > 12 || pas.length > 80) return { erreur: tr("12 participants et 80 étapes au plus, un participant au moins") };
	const ids = [...acteurs.keys()], larg = t => Math.round(6.9 * t.length), M = 20;
	// Écart entre deux colonnes voisines : le plus long message entre elles, 150 px au moins, 330 au plus (texte coupé).
	const ecart = ids.slice(1).map((id, i) => Math.min(330, Math.max(150, (larg(acteurs.get(ids[i])) + larg(acteurs.get(id))) / 2 + 40, ...pas.filter(p => p.t === "msg" && Math.abs(ids.indexOf(p.de) - ids.indexOf(p.vers)) === 1 && Math.min(ids.indexOf(p.de), ids.indexOf(p.vers)) === i).map(p => larg(p.v) + 34), ...pas.filter(p => p.t === "msg" && p.de === p.vers && ids.indexOf(p.de) === i).map(p => larg(p.v) + 60))));
	const x = [M + Math.max(60, larg(acteurs.get(ids[0])) / 2 + 14)]; ecart.forEach((e, i) => x.push(x[i] + e));
	const dernier = pas.filter(p => p.t === "msg" && p.de === p.vers && p.de === ids.at(-1)).map(p => Math.min(330, larg(p.v) + 60));
	const L = Math.round(x.at(-1) + Math.max(60, larg(acteurs.get(ids.at(-1))) / 2 + 14, ...dernier) + M);
	const o = [], fonds = [], pile = [];
	let y = 64;
	const pos = id => x[ids.indexOf(id)];
	for (const p of pas) {
		if (p.t === "ouvre") { pile.push({ y, muet: p.muet }); if (!p.muet) { o.push(`<text class="p" x="${M + 8}" y="${y + 14}" font-weight="600">${esc(court(`${{ alt: "si", opt: "si", loop: "↻" }[p.sorte] === "si" ? "" : p.sorte === "loop" ? "↻ " : ""}${p.v}`, 90))}</text>`); y += 24; } }
		else if (p.t === "sinon") { o.push(`<path class="l" stroke-dasharray="4 4" stroke-width="1" d="M${M / 2 + 4} ${y}H${L - M / 2 - 4}"/><text class="p" x="${M + 8}" y="${y + 15}" font-weight="600">${esc(court(p.v, 90))}</text>`); y += 24; }
		else if (p.t === "ferme") { const b = pile.pop(); if (b && !b.muet) { fonds.push(`<rect class="b" x="${M / 2 + 4 * pile.length}" y="${b.y}" width="${L - M - 8 * pile.length}" height="${y - b.y}" rx="6"/>`); y += 10; } }
		else if (p.t === "note") {
			const xs = p.ou.map(pos), t = court(p.v, 90), w = Math.max(larg(t) + 20, Math.max(...xs) - Math.min(...xs) + 60);
			const c = p.cote === "over" ? (Math.min(...xs) + Math.max(...xs)) / 2 : p.cote === "left of" ? xs[0] - w / 2 - 8 : xs[0] + w / 2 + 8, g = Math.max(4, Math.min(L - w - 4, c - w / 2));
			o.push(`<rect class="g2" x="${g.toFixed(1)}" y="${y}" width="${Math.min(w, L - 8).toFixed(1)}" height="24" rx="4"/><text class="t" x="${(g + Math.min(w, L - 8) / 2).toFixed(1)}" y="${y + 16}" text-anchor="middle" font-size="12">${esc(t)}</text>`); y += 36;
		} else {
			const a = pos(p.de), b = pos(p.vers), cl = p.echec ? "c" : "l", fl = p.echec ? "mc" : "m", d = p.pointille ? ` stroke-dasharray="6 4"` : "";
			if (a === b) { const t = court(p.v, 44); o.push(`<path class="${cl}" stroke-width="1.5"${d} marker-end="url(#${fl})" d="M${a} ${y + 6}h30v18h-28"/><text class="t" x="${a + 38}" y="${y + 19}" font-size="12">${esc(t)}</text>`); y += 38; }
			else { const t = court(p.v, Math.max(10, Math.floor((Math.abs(b - a) - 10) / 6.4))); o.push(`<text class="t" x="${((a + b) / 2).toFixed(1)}" y="${y + 12}" text-anchor="middle" font-size="12">${esc(t)}</text><path class="${cl}" stroke-width="1.5"${d} marker-end="url(#${fl})" d="M${a} ${y + 20}H${b + (b > a ? -2 : 2)}"/>`); y += 36; }
		}
	}
	y += 8;
	const colonnes = ids.map((id, i) => { const n = acteurs.get(id), w = Math.max(80, larg(n) + 24); return `<path class="v" d="M${x[i]} 46V${y}"/><rect class="g${i % COULEURS}" x="${(x[i] - w / 2).toFixed(1)}" y="14" width="${w}" height="32" rx="6" stroke-width="1.5"/><text class="t" x="${x[i]}" y="35" text-anchor="middle" font-weight="600">${esc(n)}</text>`; });
	return { image: svgImage(L, y + 8, fonds.join("") + colonnes.join("") + o.join("")), texte: pas.filter(p => p.t === "msg").slice(0, 30).map(p => `${acteurs.get(p.de)} → ${acteurs.get(p.vers)} : ${p.v}`).join(" ; ") };
}

module.exports = { rendrePage, schemaMermaid, IMAGE };
