// Textes passés à tr("…") ou tr`…` dans un source JS ou TS : la clé du dictionnaire anglais ({0}, {1}… pour les valeurs).
// Lecteur minimal : commentaires, chaînes, gabarits imbriqués et expressions régulières ; assez pour ce dépôt.
export function textesTr(src: string): string[] {
	const cles: string[] = []; let i = 0;
	const cuit = (s: string) => (0, eval)("`" + s + "`") as string;
	const estTr = (d: number) => /(^|[^\w$.])tr\(?\s*$/.test(src.slice(Math.max(0, d - 12), d));
	const avantRegex = () => {
		let j = i - 1; while (j >= 0 && /\s/.test(src[j])) j--;
		if (j < 0 || src[j] === "}") return true;
		if (/[\w$]/.test(src[j])) return /(^|\W)(return|typeof|case|in|of|delete|void|throw|new|else|do|await)$/.test(src.slice(Math.max(0, j - 12), j + 1));
		return !/[)\]"'`]/.test(src[j]);
	};
	function code(jusquaAccolade: boolean) {
		let prof = 0;
		while (i < src.length) {
			const c = src[i];
			if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; }
			else if (c === "/" && src[i + 1] === "*") i = src.indexOf("*/", i) + 2;
			else if (c === '"' || c === "'") { const d = i++; while (src[i] !== c) i += src[i] === "\\" ? 2 : 1; i++; if (estTr(d) && /\($/.test(src.slice(0, d).trimEnd())) cles.push((0, eval)(src.slice(d, i))); }
			else if (c === "`") gabarit();
			else if (c === "/" && avantRegex()) { i++; for (let cl = false; i < src.length && src[i] !== "\n"; i++) { if (src[i] === "\\") i++; else if (src[i] === "[") cl = true; else if (src[i] === "]") cl = false; else if (src[i] === "/" && !cl) break; } i++; }
			else { if (c === "{") prof++; else if (c === "}" && prof-- === 0 && jusquaAccolade) return; i++; }
		}
	}
	function gabarit() {
		const d = i++; let cle = "", part = "", n = 0;
		while (src[i] !== "`") {
			if (src[i] === "\\") { part += src.slice(i, i + 2); i += 2; }
			else if (src[i] === "$" && src[i + 1] === "{") { cle += cuit(part) + "{" + n++ + "}"; part = ""; i += 2; code(true); i++; }
			else part += src[i++];
		}
		i++;
		if (estTr(d)) cles.push(cle + cuit(part));
	}
	code(false);
	return cles;
}
