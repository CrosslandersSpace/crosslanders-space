import type { BookWords } from '../lib/book/words.ts';
import { bringScripts, bringStyles, pageFrom } from './bring.ts';
import { element } from './page.ts';

type Around = {
	root: HTMLElement;
	words: Pick<BookWords, 'widen' | 'narrow' | 'back'>;
	/** Where all about a thing is. */
	whole(id: string): string;
	/** To the next thing of the list, or the one before. */
	step(by: 1 | -1): void;
	/** To a thing that is named there. */
	follow(id: string, name: string): void;
	/** Which thing has the whole room now, with its page if that is known already. null: none, and the list is what one sees. */
	turned(id: string | null, address?: string): void;
};
/** The place at the side for the thing that is open: its small picture at once, then the large one or its model. Widened it has all that there is about it. */
export function openLook(place: HTMLElement, closed: () => void, around: Around) {
	const part = (name: string) => place.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
	const [stage, facts, all, widen] = [part('stage'), part('facts'), part('all'), part('widen')];
	let asked: AbortController | null = null;
	let read: AbortController | null = null;
	let shown: string | null = null;
	/** What the wide side has now. A page of one thing comes with it. */
	let whole: string | null = around.root.dataset.opened ? around.whole(around.root.dataset.opened) : null;
	let wide = !place.hidden;
	/** What the reader opened: a dye is shown on another thing. */
	let about: string | null = null;
	/** Which of its looks is wanted. */
	let wanted: number | undefined;
	const choose = () => wanted !== undefined && stage.querySelectorAll<HTMLInputElement>('[data-looks] input')[wanted]?.click();
	const partOf = async (address: string, what: string, signal: AbortSignal) => {
		const answer = await fetch(address, { signal, headers: { accept: 'text/html' } });
		if (!answer.ok) return null;
		const page = pageFrom(await answer.text(), answer.url);
		const found = page.querySelector(what);
		await bringStyles(page);
		return found && !signal.aborted ? { found: document.importNode(found, true) as HTMLElement, page } : null;
	};
	const empty = () => {
		read?.abort();
		whole = null;
		if (all.firstChild) document.dispatchEvent(new CustomEvent('screen-out', { detail: [all] }));
		all.replaceChildren();
		all.setAttribute('aria-busy', 'false');
	};
	const readAll = (address: string, at = '') => {
		if (whole === address) return;
		empty();
		whole = address;
		all.setAttribute('aria-busy', 'true');
		const now = (read = new AbortController());
		void partOf(address, '[data-whole-of]', now.signal)
			.then((got) => {
				if (now.signal.aborted) return;
				if (!got) return void (whole = null);
				// What is no thing of the book opens beside it, so that the reader keeps the place.
				all.replaceChildren(got.found);
				outward();
				if (wide) around.turned(about, got.found.dataset.address);
				bringScripts(got.page);
				document.dispatchEvent(new CustomEvent('screen-in', { detail: [all] }));
				if (at) goTo(at);
				else all.scrollTop = 0;
			})
			.catch(() => now.signal.aborted || (whole = null))
			.finally(() => now.signal.aborted || all.setAttribute('aria-busy', 'false'));
	};
	const outward = () => {
		for (const link of all.querySelectorAll<HTMLAnchorElement>('a[href]')) if (!inside(link)) link.target = '_blank';
	};
	const goTo = (id: string) => all.querySelector(`#${CSS.escape(id)}`)?.scrollIntoView({ block: 'start' });
	/** The number of a thing, or a part or another page of what is open. */
	const inside = (link: HTMLAnchorElement): { thing: string } | { page: string; part: string } | null => {
		const { origin, pathname, search, hash } = new URL(link.getAttribute('href')!, new URL(around.whole(about!), location.href));
		if (origin !== location.origin) return null;
		if (pathname === around.whole(about!)) return { page: pathname + search, part: decodeURIComponent(hash.slice(1)) };
		const thing = /^\/[^/]+\/items\/(\d+)$/.exec(pathname)?.[1];
		return thing === undefined ? null : { thing };
	};
	all.addEventListener('click', (event) => {
		const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
		if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
		const to = inside(link);
		if (!to) return;
		event.preventDefault();
		if ('thing' in to) return around.follow(to.thing, link.textContent!.trim());
		if (to.page === whole || !to.page.includes('?')) return goTo(to.part);
		readAll(to.page, to.part);
	});
	const paint = () => {
		const isWide = wide && !place.hidden;
		around.root.classList.toggle('broad', isWide);
		all.hidden = !isWide;
		widen.setAttribute('aria-expanded', String(isWide));
		const said = widen.querySelector<HTMLElement>('[data-part="widen-words"]')!;
		said.textContent = widen.title = isWide ? around.words.narrow : around.words.widen;
		// Of the quick view the sign is enough.
		said.classList.toggle('raw', !isWide);
		if (isWide && about !== null) readAll(around.whole(about));
		else empty();
		around.turned(isWide ? about : null);
	};
	const setWide = (now: boolean) => {
		wide = now;
		paint();
		around.root.querySelector('main .chosen')?.scrollIntoView({ block: 'nearest' });
	};
	widen.addEventListener('click', () => setWide(!wide));
	part('before').addEventListener('click', () => around.step(-1));
	part('after').addEventListener('click', () => around.step(1));
	const leave = () => {
		asked?.abort();
		document.dispatchEvent(new CustomEvent('screen-out', { detail: [stage] }));
		stage.replaceChildren();
	};
	const close = () => {
		leave();
		shown = about = null;
		wide = false;
		place.hidden = true;
		paint();
		closed();
	};
	part('close').addEventListener('click', close);
	document.addEventListener('keydown', (event) => {
		if (place.hidden || document.querySelector('dialog[open]')) return;
		if (event.key === 'Escape') return close();
		// The arrows belong to what one writes in, turns or chooses with.
		if (!wide || event.ctrlKey || event.metaKey || event.altKey || (event.target as Element).closest('input, select, textarea, canvas, [tabindex="0"], [role="slider"]')) return;
		if (event.key === 'ArrowRight') around.step(1);
		else if (event.key === 'ArrowLeft') around.step(-1);
	});
	if (whole !== null) {
		about = around.root.dataset.opened!;
		outward();
	}
	return {
		close,
		/** Opens the next thing with all about it. */
		widen: () => void (wide = true),
		show(id: string, address: string, small: string | undefined, said: HTMLElement[], look?: number, of = id) {
			wanted = look;
			about = of;
			facts.replaceChildren(...said);
			facts.scrollTop = 0;
			place.hidden = false;
			if (shown === id) {
				paint();
				return void choose();
			}
			shown = id;
			leave();
			paint();
			if (small) stage.append(element('img', { src: small, alt: '', className: 'soon' }));
			const now = (asked = new AbortController());
			void partOf(address, '[data-look-of]', now.signal)
				.then((got) => {
					if (!got) return;
					stage.replaceChildren(got.found);
					choose();
					bringScripts(got.page);
					document.dispatchEvent(new CustomEvent('screen-in', { detail: [stage] }));
					// Without its large picture the small one stays.
				})
				.catch(() => {});
		}
	};
}
