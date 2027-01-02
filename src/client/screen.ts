import { bringScripts, bringStyles, pageFrom, TOO_LONG } from './bring.ts';

/**
 * From one screen of the site to the next without a new page: what stands in `[data-screen]` is taken from the page
 * that a link leads to. The address follows each step, so going back and opening it anew work as without this. If
 * anything is not as expected, the browser goes there itself.
 *
 * On the front page the screen is laid into the place that is open, and the living scene stays behind it. Its address
 * then ends with the name of the place, which the scene follows. A place with `data-lay` has its list from the start: it
 * is laid there when the place is opened, and nothing is chosen until the reader chooses.
 *
 * `screen-out` and `screen-in` on the document name the elements that go and that have come, for scripts that belong to them.
 */
const SCREEN = '[data-screen]';
const PANE = '[data-pane]';
/** Pages that were just seen, for the way back. */
const KEPT = 12;
/** Milliseconds. So long nothing says that it is waiting. */
const SOON = 250;

type Seen = { html: string; address: string };
const seen = new Map<string, Seen>();
const addressOf = ({ pathname, search }: URL | Location) => pathname + search;
const LANGUAGES = '.shell > header summary:has(.short) + ul';
const languagesOf = (page: Document) => [...(page.querySelector(LANGUAGES)?.childNodes ?? [])].map((n) => document.importNode(n, true));
const front = document.querySelector('[data-waystation]') ? { address: location.pathname, title: document.title, languages: languagesOf(document) } : null;
let shown = addressOf(location);
const onIsland = (address: string) => front !== null && address.split('?')[0] === front.address;
let asked: AbortController | null = null;

const languageOf = (path: string) => path.split('/')[1];
/** A page of ours in this language, and not only another part of this one. */
function isStep(to: URL): boolean {
	if (to.origin !== location.origin || languageOf(to.pathname) !== languageOf(location.pathname)) return false;
	return addressOf(to) !== shown || to.hash === '';
}
const say = (name: 'screen-out' | 'screen-in', elements: Element[]) => document.dispatchEvent(new CustomEvent<Element[]>(name, { detail: elements }));
const childrenOf = (e: Element) => [...e.childNodes];
const paneOf = (e: Element) => `${e.getAttribute('data-pane')} ${e.getAttribute('data-key')}`;
const panesIn = (e: Element) => (e.matches(PANE) ? [e] : [...e.querySelectorAll(PANE)]);

/** Puts what is new into what is there. A pane of the same name and key stays as it is, with its place and its pictures. */
function merge(old: Element, made: Element, come: Element[]): void {
	for (const { name } of [...old.attributes]) if (!made.hasAttribute(name)) old.removeAttribute(name);
	for (const { name, value } of [...made.attributes]) old.setAttribute(name, value);
	const left = [...old.children];
	/** Of a new child: the old one that has a pane in common with it. */
	const partner = new Map<Node, Element>();
	for (const child of made.children) {
		const keys = panesIn(child).map(paneOf);
		const at = left.findIndex((o) => o.matches(PANE) === child.matches(PANE) && panesIn(o).some((p) => keys.includes(paneOf(p))));
		// In their order: what is moved loses its place.
		if (at >= 0) partner.set(child, left.splice(0, at + 1)[at]!);
	}
	const stays = new Set<Node>(partner.values());
	for (const child of childrenOf(old)) if (!stays.has(child)) child.remove();
	let before: Node | null = old.firstChild;
	for (const child of childrenOf(made)) {
		const same = partner.get(child);
		if (!same) {
			if (child instanceof Element) come.push(child);
			old.insertBefore(child, before);
			continue;
		}
		before = same.nextSibling;
		if (!same.matches(PANE)) {
			merge(same, child as Element, come);
			continue;
		}
		const now = new Map([...(child as Element).querySelectorAll('a[href]')].map((a) => [a.getAttribute('href'), a.getAttribute('aria-current')]));
		for (const a of same.querySelectorAll('a[href]')) {
			const current = now.get(a.getAttribute('href'));
			if (current) a.setAttribute('aria-current', current);
			else a.removeAttribute('aria-current');
		}
	}
}

/**
 * Puts what is new around `kept`, up to `within`. The field itself is not moved: it would lose the focus, the keyboard of a
 * phone and the word that is being written.
 */
function around(kept: Element, theirs: Element, within: Element, come: Element[]): void {
	for (let [mine, other] = [kept, theirs]; mine !== within; [mine, other] = [mine.parentElement!, other.parentElement!]) {
		for (const child of childrenOf(mine.parentElement!)) if (child !== mine) child.remove();
		const all = childrenOf(other.parentElement!);
		const at = all.indexOf(other);
		come.push(...all.filter((n) => n instanceof Element && n !== other) as Element[]);
		mine.before(...all.slice(0, at));
		mine.after(...all.slice(at + 1));
	}
}
/** The names of the elements from the field up to its pane. Only if they are the same can the field stay. */
const wayTo = (field: Element) => {
	const way: string[] = [];
	for (let e: Element | null = field; e && !e.matches(PANE); e = e.parentElement) way.push(e.localName);
	return way.join(' ');
};

const screenNow = () => document.querySelector<HTMLElement>(SCREEN);
/** The place of the island whose name the address ends with. */
const placeAt = (hash: string) => (front ? document.getElementById(hash.slice(1).split('-')[0]!) : null);
/** `part`: what the end of the address names, if it is in the screen. `from`: what was open. Back on the list the reader is where they left it. */
function focusOn(screen: HTMLElement, part = '', from = ''): void {
	const named = part.length > 1 ? screen.querySelector<HTMLElement>(`#${CSS.escape(part.slice(1))}`) : null;
	// A search leads to what was found, though the button of its own list has the address that was open.
	const left = !named && from !== '' && !screen.querySelector("[data-pane='facts']") && [...screen.querySelectorAll<HTMLElement>("[data-pane='list'] a[href]")].find((a) => a.getAttribute('href') === from);
	if (left) return left.focus();
	const title = named ?? screen.querySelector<HTMLElement>('h1, h2') ?? screen;
	title.tabIndex = -1;
	title.focus({ preventScroll: true });
	// What was found below a form that fills a small window would itself be out of sight.
	named?.scrollIntoView({ block: named.getBoundingClientRect().top < innerHeight / 3 ? 'nearest' : 'start' });
}

/** The title and the languages that the header leads to are those of what is shown. */
function nameAs(title: string, languages: Node[]): void {
	document.title = title;
	if (languages.length > 0) document.querySelector(LANGUAGES)?.replaceChildren(...languages.map((n) => n.cloneNode(true)));
}
function clear(): void {
	const old = screenNow();
	if (!old) return;
	say('screen-out', [old]);
	old.remove();
}

/** The island itself again, without what lay over it. */
function backToIsland(to: URL, push: boolean): void {
	clear();
	nameAs(front!.title, front!.languages);
	shown = push ? front!.address : addressOf(to);
	if (!push) return;
	const hash = to.hash || '#island';
	if (hash === location.hash) {
		history.pushState(null, '', front!.address + hash);
		placeAt(hash)?.focus({ preventScroll: true });
		settle();
		return;
	}
	history.pushState(null, '', front!.address);
	// Only this tells the scene and the styles which place is open.
	location.replace(hash);
}
/** The place that is open has its list, and what lay in another one is gone. */
function settle(): void {
	if (!front || !onIsland(addressOf(location))) return;
	const place = placeAt(location.hash);
	if (screenNow() && !place?.contains(screenNow())) clear();
	if (place?.dataset['lay'] && !screenNow()) void go(new URL(location.href), false);
}

async function read(address: string, signal: AbortSignal): Promise<Seen> {
	const known = seen.get(address);
	if (known) return known;
	const answer = await fetch(address, { signal, headers: { accept: 'text/html' } });
	if (!answer.ok) throw new Error(String(answer.status));
	const page = { html: await answer.text(), address: addressOf(new URL(answer.url)) };
	seen.set(address, page);
	if (seen.size > KEPT) seen.delete(seen.keys().next().value!);
	return page;
}

/** The page itself has a title already. */
function lowerTitles(within: Element): void {
	for (const title of within.querySelectorAll('h1')) {
		const lower = document.createElement('h2');
		for (const { name, value } of title.attributes) lower.setAttribute(name, value);
		lower.append(...title.childNodes);
		title.replaceWith(lower);
	}
}

const WIDE = matchMedia('(min-width: 52.01rem)');
/** Milliseconds. A busy page gets the first of the list all the same. */
const LATEST = 2000;
/**
 * The first of a list lies open beside it on a wide window, so that the screen is not half empty. It is brought when the list
 * is there, into the room that is kept for it: nobody asked for it, so the address and the focus stay.
 */
async function bringFirst(): Promise<void> {
	const room = document.querySelector<HTMLElement>(`${SCREEN} > [data-later]`);
	if (!room || !WIDE.matches || room.hasAttribute('aria-busy')) return;
	room.setAttribute('aria-busy', 'true');
	const address = room.dataset['later']!;
	const own = !asked || asked.signal.aborted ? (asked = new AbortController()) : asked;
	try {
		const page = pageFrom((await read(address, own.signal)).html, address);
		await bringStyles(page);
		// The reader has gone on.
		if (own.signal.aborted || !room.isConnected) return room.removeAttribute('aria-busy');
		const panes = [...page.querySelectorAll(`${SCREEN} > :is([data-pane='facts'], [data-pane='thing'])`)].map((p) => document.importNode(p, true));
		if (panes.length === 0) return;
		// The list has the title of this page.
		panes.forEach(lowerTitles);
		for (const tile of document.querySelectorAll(`${SCREEN} [data-pane='list'] :is(.results, [data-tiles]) a[href]`)) if (tile.getAttribute('href') === address) tile.setAttribute('aria-current', 'true');
		room.replaceWith(...panes);
		bringScripts(page);
		say('screen-in', panes);
	} catch {
		// The list is all that was asked for.
		room.removeAttribute('aria-busy');
	}
}
const whenQuiet = () => ('requestIdleCallback' in window ? requestIdleCallback(() => void bringFirst(), { timeout: LATEST }) : setTimeout(() => void bringFirst(), LATEST / 4));

/** Milliseconds without a key. Longer while a word is still being put together, as in Japanese; the keyboards of phones do that all the time. */
const PAUSE = 300;
const WRITING = 600;
/** Until the first of an answer is brought: the next letter would only take it away again. */
const SETTLED = 1000;
let pause: ReturnType<typeof setTimeout> | undefined;
/** Says how many there are. It stays, because only a change in it is read out. */
let told: HTMLElement | null = null;
function tell(words: string): void {
	if (!told) {
		told = document.createElement('p');
		told.className = 'raw';
		told.setAttribute('role', 'status');
		document.body.append(told);
	}
	told.textContent = words;
}

/** `push`: a new step. Otherwise the browser has already changed the address. `field`: the reader is typing in it, and stays there. */
async function go(to: URL, push: boolean, field: HTMLInputElement | null = null): Promise<void> {
	clearTimeout(pause);
	asked?.abort();
	const own = (asked = new AbortController());
	const root = document.documentElement;
	root.removeAttribute('data-waiting');
	const place = placeAt(push ? location.hash : to.hash);
	const list = place?.dataset['lay'];
	const island = onIsland(addressOf(to));
	if (island && (push || !list)) return backToIsland(to, push);
	/** The list of the place, which has the address of the island. */
	const isHome = island || addressOf(to) === list;
	const slow = setTimeout(() => root.setAttribute('data-waiting', ''), SOON);
	// A line can be cut without an end. Then the browser goes there itself, and says what is wrong.
	const late = setTimeout(() => own.abort(TOO_LONG), TOO_LONG);
	try {
		const { html, address } = await read(isHome ? list! : addressOf(to), own.signal);
		const page = pageFrom(html, address);
		const found = page.querySelector<HTMLElement>(SCREEN);
		const old = screenNow();
		if (!found || !(old ?? place)) throw new Error('no screen');
		await bringStyles(page);
		if (own.signal.aborted) return;
		const made = document.importNode(found, true);
		if (list) {
			// The resident stands where the first of the list would lie.
			made.querySelector('[data-later]')?.remove();
			lowerTitles(made);
		}
		const come: Element[] = [];
		const theirs = field && made.querySelector(`#${CSS.escape(field.id)}`);
		if (field) {
			// The reader has gone on, or this is another form: what is there stays, and the button still leads on.
			if (!theirs || !field.isConnected || wayTo(theirs) !== wayTo(field)) return;
			// So that the pane around it is kept.
			field.closest(PANE)!.setAttribute('data-key', theirs.closest(PANE)!.getAttribute('data-key')!);
		}
		if (old) {
			// Told before anything goes, so that each can end what it has begun.
			const keys = new Set(panesIn(made).map(paneOf));
			const panes = panesIn(old);
			say('screen-out', panes.some((p) => keys.has(paneOf(p))) ? panes.filter((p) => !keys.has(paneOf(p))) : [old]);
			merge(old, made, come);
			if (field) around(field, theirs!, field.closest(PANE)!, come);
		} else {
			place!.append(made);
			come.push(made);
		}
		if (isHome) nameAs(front!.title, front!.languages);
		else nameAs(page.title, languagesOf(page));
		const from = shown;
		shown = isHome ? front!.address : address;
		const end = shown + (place ? `#${place.id}` : field ? '' : to.hash);
		// One search is one step back, however many letters it had.
		if (field && (history.state as { typed?: true } | null)?.typed) history.replaceState({ typed: true }, '', end);
		else if (push) history.pushState(field && { typed: true }, '', end);
		bringScripts(page);
		if (field) tell(document.getElementById('found')?.textContent ?? '');
		// Nobody has pressed anything in a list that is laid with its place.
		else if (old || !isHome) focusOn(old ?? made, to.hash, from);
		say('screen-in', come);
		if (field) pause = setTimeout(whenQuiet, SETTLED);
		else whenQuiet();
	} catch {
		// While one types nothing is lost without an answer.
		if ((own.signal.aborted && own.signal.reason !== TOO_LONG) || field) return;
		// What stands in the place leads there too.
		if (isHome && !push) backToIsland(to, false);
		else if (push) location.assign(to);
		else location.reload();
	} finally {
		clearTimeout(slow);
		clearTimeout(late);
		if (asked === own) root.removeAttribute('data-waiting');
	}
}

/** Where a form leads. What was left empty is not in its address. */
function addressFrom(form: HTMLFormElement, by: HTMLElement | null = null): URL {
	const to = new URL(form.action);
	const given = [...new FormData(form, by)].flatMap(([name, value]) => (typeof value === 'string' && value !== '' ? [[name, value]] : []));
	to.search = new URLSearchParams(given).toString();
	return to;
}
/** On the front page also what a resident says before anything was opened. */
const isOurs = (e: Element) => e.closest(SCREEN) !== null || e.closest('[data-talk]') !== null;
function listen(): void {
	document.addEventListener('click', (event) => {
		if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
		if (!link || link.target || link.hasAttribute('download')) return;
		// A link of the island to one of its parts, while the address is the one of a step.
		const part = link.getAttribute('href')!;
		if (front && !onIsland(shown) && part.startsWith('#') && link.closest('[data-waystation]') && !link.closest(SCREEN)) {
			event.preventDefault();
			asked?.abort();
			backToIsland(new URL(front.address + part, location.href), true);
			return;
		}
		if (!isOurs(link)) return;
		const to = new URL(link.href);
		if (!isStep(to)) return;
		event.preventDefault();
		void go(to, true);
	});
	document.addEventListener('submit', (event) => {
		const form = event.target as HTMLFormElement;
		if (event.defaultPrevented || form.method !== 'get' || !isOurs(form)) return;
		const to = addressFrom(form, event.submitter);
		// Its answer came while it was typed.
		if (addressOf(to) === shown && screenNow()) {
			event.preventDefault();
			clearTimeout(pause);
			asked?.abort();
			focusOn(screenNow()!, to.hash);
			whenQuiet();
			return;
		}
		if (!isStep(to)) return;
		event.preventDefault();
		void go(to, true);
	});
	document.addEventListener('input', (event) => {
		const field = event.target as HTMLInputElement;
		if (!field.matches('[data-answers]') || !field.form || !isOurs(field)) return;
		clearTimeout(pause);
		// What was asked for the letters before is of no use now.
		asked?.abort();
		pause = setTimeout(
			() => {
				const to = field.form && addressFrom(field.form);
				if (to && field.isConnected && addressOf(to) !== shown) void go(to, true, field);
			},
			(event as InputEvent).isComposing ? WRITING : PAUSE
		);
	});
	addEventListener('popstate', () => {
		clearTimeout(pause);
		if (addressOf(location) !== shown) void go(new URL(location.href), false);
		else asked?.abort();
	});
	addEventListener('hashchange', settle);
	/** Before the scene hears it, which would only change the end of an address that is not its own. */
	addEventListener(
		'keydown',
		(event) => {
			// What lies open over the screen closes first, which the browser does itself.
			if (event.key !== 'Escape' || !front || !screenNow() || document.querySelector(':popover-open')) return;
			event.preventDefault();
			// First the card closes, then the place.
			const back = placeAt(location.hash)?.dataset['lay'] && screenNow()!.querySelector<HTMLElement>('[data-back]');
			if (back) back.click();
			else backToIsland(new URL(`${front.address}#island`, location.href), true);
		},
		{ capture: true }
	);
}
/** The front page brings this too. It works once. */
if (!('steps' in document.documentElement.dataset)) {
	document.documentElement.dataset['steps'] = '';
	listen();
	settle();
	whenQuiet();
	WIDE.addEventListener('change', whenQuiet);
}
