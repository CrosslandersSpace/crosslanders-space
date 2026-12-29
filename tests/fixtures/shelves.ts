/** The sample has one of each. Here are as many as in a real release, with long words: the songs, and the tiles of the items. */
export const MANY = `const ask = window.fetch; window.fetch = async (address, ...rest) => {
	const answer = await ask(address, ...rest);
	const { pathname } = new URL(address, location.href);
	if (/^\\/[a-zA-Z-]+\\/items$/.test(pathname)) {
		const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
		for (const list of page.querySelectorAll("[data-part='every'] .results")) {
			const some = [...list.children];
			for (let i = some.length; some.length > 0 && i < 60; i++) list.append(some[i % some.length].cloneNode(true));
			for (const name of list.querySelectorAll('.name')) name.textContent = 'An invented thing with a long name';
		}
		return Object.defineProperty(new Response(page.documentElement.outerHTML), 'url', { value: answer.url });
	}
	if (!pathname.endsWith('/shelf/songs')) return answer;
	const [one] = await answer.json();
	return Response.json(Array.from({ length: 60 }, (_, i) => ({ ...one, name: { text: i + ' ' + one.name.text.repeat(3) }, get: [{ text: 'An invented currency' }, { text: ' ×1200' }] })));
};`;
