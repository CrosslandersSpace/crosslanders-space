/** Below a thing: the first titles of the questions about it, once this part is in sight. Without it the link leads to all of them. */
const MOST = 3;
const PLACE = '[data-questions-about]';
const SEEN = new WeakSet<Element>();

async function bring(place: HTMLElement): Promise<void> {
	const { href } = place.querySelector<HTMLAnchorElement>('a[href*="about="]')!;
	const answer = await fetch(href, { headers: { accept: 'text/html' } });
	if (!answer.ok) return;
	const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
	const titles = [...page.querySelectorAll('#found a[href*="ask="]')].slice(0, MOST);
	const list = place.querySelector<HTMLElement>('[data-titles]')!;
	list.replaceChildren(
		...titles.map((title) => {
			const row = document.createElement('li');
			row.append(document.importNode(title, true));
			return row;
		})
	);
	list.hidden = titles.length === 0;
}
const watch = new IntersectionObserver((entries) => {
	for (const { isIntersecting, target } of entries) {
		if (!isIntersecting) continue;
		watch.unobserve(target);
		// What does not come is not missed: the link is there.
		bring(target as HTMLElement).catch(() => undefined);
	}
});
function connect(): void {
	for (const place of document.querySelectorAll(PLACE)) {
		if (SEEN.has(place)) continue;
		SEEN.add(place);
		watch.observe(place);
	}
}
connect();
document.addEventListener('screen-in', connect);
