const LENGTH = 40;

/** The beginning of a text on one line, cut behind a word of its language, with a mark where it was cut. */
export function beginning(text: string, language: string, length = LENGTH): string {
	const line = text.replace(/\s+/g, ' ').trim();
	if (line.length <= length) return line;
	let end = 0;
	for (const { segment, index, isWordLike } of new Intl.Segmenter(language, { granularity: 'word' }).segment(line)) {
		if (index + segment.length > length) break;
		if (isWordLike) end = index + segment.length;
	}
	// A single word that is longer than all of the place.
	return `${end > 0 ? line.slice(0, end) : [...line].slice(0, length).join('')}…`;
}
