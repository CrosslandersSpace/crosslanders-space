/** The sample has one of each. Here are as many as in a real release, with long words. */
export const MANY = `const ask = window.fetch; window.fetch = async (address, ...rest) => {
	const answer = await ask(address, ...rest);
	if (!String(address).includes('/shelf/')) return answer;
	if (String(address).includes('/shelf/items')) {
		const found = await answer.json();
		const long = (item, i) => ({ ...item, name: { text: 'An invented thing with a long name, number ' + i } });
		if (!found.items) return Response.json({ ...long(found, 0), rows: Array.from({ length: 12 }, (_, i) => ({ title: 'A way', lines: [[{ text: 'An invented place, for 1,200 of an invented currency ' + i }]], mark: 'Open' })) });
		return Response.json({ ...found, items: Array.from({ length: 60 }, (_, i) => long(found.items[i % found.items.length], i)), total: 4000, pages: 67 });
	}
	const [one] = await answer.json();
	const songs = String(address).endsWith('songs');
	const more = (i) => songs ? { ...one, name: { text: i + ' ' + one.name.text.repeat(3) }, get: [{ text: 'An invented currency' }, { text: ' ×1200' }] } : { ...one, question: { text: 'What does one do with invented thing ' + i + '?' }, answer: [{ text: 'A long answer of this site. '.repeat(12) }] };
	return Response.json(Array.from({ length: songs ? 60 : 6 }, (_, i) => more(i)));
};`;
