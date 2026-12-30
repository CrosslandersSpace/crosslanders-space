/** After these a new word begins inside a German compound. */
const JOINTS = /(ungs|heits|keits|schafts|ions|täts|baum|haus|holz|papier|wolken|blumen|bibliotheks|willkommens|zweck)(?=\p{L}{4,})/giu;
/** Before these too, because they are words of their own at the end of many names. */
const LAST =
	/(?<=\p{L}{4})(?=(?:angebot|angelegen|anpassung|antenne|aufkleber|ausdauer|ausgabe|auslosung|automat|bank|baum|becken|belohnung|beutel|bett|blume|blüte|boden|bonbon|brille|brunnen|bühne|bürste|butter|dach|details|einsatz|einstell|ereignis|etikett|emulsion|fenster|fisch|fleisch|flügel|formation|fortschritt|foto|fragment|gabe|gegenst|geländer|geschenk|geschichte|gestell|gipfel|girlande|grenze|haken|halter|haus|himmel|hocker|hose|jacke|kanone|kappe|karte|kasse|kasten|kette|kiste|kleid|knospe|koffer|kristall|kuchen|lampe|laterne|leuchte|lichter|limit|liste|mantel|marke|markise|marmelade|matte|mauer|muster|mütze|nachricht|nektar|oberfläche|objekt|ohren|overall|palette|pflanze|pfosten|platte|plattform|poster|pullover|punkte|qualität|regal|rohr|rucksack|schild|schleim|schlüssel|schnitzerei|schrank|schuhe|schürze|schweif|spender|spiegel|spross|station|ständer|stiefel|stuhl|stufe|tasche|teppich|theke|thron|tisch|tür|tränen|trank|truhe|untergang|versteck|verbind|weste|zentrum|zeichnung)\p{L}*)/giu;

const VOWEL = 'aeiouyäöüáéíóúàèìòùâêôãõąęıœ';
/** Where a German word most likely ends inside another: at the s, en, er or el that joins two words. */
const SEAMS = new RegExp(`(?<=[lnrtgdkm]s)(?=[bdfgklmnrvwz]|sch|p)|(?<=e[nrl])(?=(?:[bdfhklmpvw]|[bfgkp][lr]|sch|sp|wr|kn)[${VOWEL}])`, 'giu');
/** Between two syllables, in all languages with these letters: a consonant goes with the vowel after it. */
const SYLLABLES = new RegExp(`(?<=[${VOWEL}])(?=[bcdfgjklmnprstvwzßçñłśźżćńğş][${VOWEL}])|(?<=[${VOWEL}][lmnr])(?=[bcdfkmpstvw][${VOWEL}])|(?<=[${VOWEL}]([fmnpst]))(?=\\1[${VOWEL}])`, 'giu');
/** After this e the consonant belongs to it, where another word follows: not "Banane-neinsatz". */
const JOINED = /(?<![gb])e$/iu;
/** As many letters as one line of a small tile surely holds. */
export const TILE = 10;

/** A piece that does not fit is divided near its middle, where two words meet or else between two syllables, and never near its ends. */
function divided(piece: string, german: boolean): string {
	if (piece.length <= TILE) return piece;
	const middle = piece.length / 2;
	const nearest = (kind: RegExp) =>
		[...piece.matchAll(kind)]
			.map((m) => m.index)
			.filter((at) => at >= 4 && piece.length - at >= 4 && !(german && kind === SYLLABLES && JOINED.test(piece.slice(0, at)) && /^[nrl]/i.test(piece.slice(at))))
			.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
	const at = (german ? nearest(SEAMS) : undefined) ?? nearest(SYLLABLES);
	return at === undefined ? piece : `${divided(piece.slice(0, at), german)}\u00ad${divided(piece.slice(at), german)}`;
}

/**
 * Very long German names get soft hyphens where two words meet, for a browser that has no dictionary for `hyphens: auto`:
 * without one it would break anywhere and show no hyphen. Only for what is shown, never for what is compared.
 * `long`: how many letters a word has that needs it. It is less where the names stand on small tiles.
 */
export const softBreaks = (text: string, language: string, long = 17): string =>
	language === 'de' ? text.replace(/\p{L}+/gu, (word) => (word.length < long ? word : word.replace(JOINTS, '$1\u00ad').replace(LAST, '\u00ad'))) : text;

/** For a name on a small tile, in any language: no word in it is longer than a line without a place for a hyphen. */
export const tileBreaks = (text: string, language: string): string =>
	softBreaks(text, language, TILE + 1).replace(/[\p{Script=Latin}]+/gu, (piece) => divided(piece, language === 'de'));
