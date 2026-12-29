/**
 * From one screen of the site to the next without a new page: what stands in `[data-screen]` is taken from the page
 * that a link leads to. The address follows each step, so going back and opening it anew work as without this. If
 * anything is not as expected, the browser goes there itself.
 *
 * On the front page the screen is laid into the place that is open, and the living scene stays behind it. Its address
 * then ends with the name of the place, which the scene follows.
 *
 * `screen-out` and `screen-in` on the document name the elements that go and that have come, for scripts that belong to them.
 */
const SCREEN = '[data-screen]';
const PANE = '[data-pane]';
/** Pages that were just seen, for the way back. */
const KEPT = 12;
/** Milliseconds. So long nothing says that it is waiting. */
const SOON = 250;
/** A style that does not come must not hold the page. */
const STYLE = 3000;

type Seen = { html: string; address: string };
const seen = new Map<string, Seen>();
const addressOf = ({ pathname, search }: URL | Location) => pathname + search;
const front = document.querySelector('[data-waystation]') ? { address: addressOf(location), title: document.title } : null;
let shown = addressOf(location);
/** The shelves of the island write what is chosen behind the question mark: that is no step. */
const onIsland = (address: string) => front !== null && address.split('?')[0] === front.address.split('?')[0];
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

/** The build writes these from the root, so they mean the same at each address. */
const absolute = (of: Element, name: string) => new URL(of.getAttribute(name)!, location.href).href;
/** What the page of the new screen has in its head and this one does not. */
function missing(page: Document, what: string, name: string): Element[] {
	const have = new Set([...document.head.querySelectorAll(what)].map((e) => absolute(e, name)));
	return [...page.head.querySelectorAll(what)].filter((e) => !have.has(absolute(e, name)));
}
const bringStyles = (page: Document) =>
	Promise.all(
		missing(page, 'link[rel="stylesheet"][href]', 'href').map(
			(link) =>
				new Promise<void>((done) => {
					const own = document.createElement('link');
					own.rel = 'stylesheet';
					own.href = absolute(link, 'href');
					own.onload = own.onerror = () => done();
					setTimeout(done, STYLE);
					document.head.append(own);
				})
		)
	);
/** After the screen, so that they find it. */
function bringScripts(page: Document): void {
	for (const script of missing(page, 'script[type="module"][src]', 'src')) {
		const own = document.createElement('script');
		own.type = 'module';
		own.src = absolute(script, 'src');
		document.head.append(own);
	}
}

const screenNow = () => document.querySelector<HTMLElement>(SCREEN);
/** The place of the island whose name the address ends with. */
const placeAt = (hash: string) => (front ? document.getElementById(hash.slice(1).split('-')[0]!) : null);
function focusOn(screen: HTMLElement): void {
	const title = screen.querySelector<HTMLElement>('h1, h2') ?? screen;
	title.tabIndex = -1;
	title.focus({ preventScroll: true });
}

/** The island itself again, without what lay over it. */
function backToIsland(to: URL, push: boolean): void {
	const old = screenNow();
	if (old) {
		say('screen-out', [old]);
		old.remove();
	}
	document.title = front!.title;
	shown = push ? front!.address : addressOf(to);
	if (!push) return;
	const hash = to.hash || '#island';
	if (hash === location.hash) {
		history.pushState(null, '', front!.address + hash);
		placeAt(hash)?.focus({ preventScroll: true });
		return;
	}
	history.pushState(null, '', front!.address);
	// Only this tells the scene and the styles which place is open.
	location.replace(hash);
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

/** `push`: a new step. Otherwise the browser has already changed the address. */
async function go(to: URL, push: boolean): Promise<void> {
	asked?.abort();
	const own = (asked = new AbortController());
	const root = document.documentElement;
	root.removeAttribute('data-waiting');
	if (onIsland(addressOf(to))) return backToIsland(to, push);
	const place = placeAt(push ? location.hash : to.hash);
	const slow = setTimeout(() => root.setAttribute('data-waiting', ''), SOON);
	try {
		const { html, address } = await read(addressOf(to), own.signal);
		const page = new DOMParser().parseFromString(html, 'text/html');
		const found = page.querySelector<HTMLElement>(SCREEN);
		const old = screenNow();
		if (!found || !(old ?? place)) throw new Error('no screen');
		await bringStyles(page);
		if (own.signal.aborted) return;
		const made = document.importNode(found, true);
		const come: Element[] = [];
		if (old) {
			// Told before anything goes, so that each can end what it has begun.
			const keys = new Set(panesIn(made).map(paneOf));
			const panes = panesIn(old);
			say('screen-out', panes.some((p) => keys.has(paneOf(p))) ? panes.filter((p) => !keys.has(paneOf(p))) : [old]);
			merge(old, made, come);
		} else {
			place!.append(made);
			come.push(made);
		}
		document.title = page.title;
		const languages = '.shell > header summary:has(.short) + ul';
		const [mine, theirs] = [document.querySelector(languages), page.querySelector(languages)];
		if (mine && theirs) mine.replaceChildren(...document.importNode(theirs, true).childNodes);
		if (push) history.pushState(null, '', address + (place ? `#${place.id}` : to.hash));
		shown = address;
		bringScripts(page);
		focusOn(old ?? made);
		say('screen-in', come);
	} catch {
		if (own.signal.aborted) return;
		if (push) location.assign(to);
		else location.reload();
	} finally {
		clearTimeout(slow);
		if (asked === own) root.removeAttribute('data-waiting');
	}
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
		const to = new URL(form.action);
		const given = [...new FormData(form, event.submitter)].flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : []));
		to.search = new URLSearchParams(given).toString();
		if (!isStep(to)) return;
		event.preventDefault();
		void go(to, true);
	});
	addEventListener('popstate', () => {
		if (addressOf(location) !== shown) void go(new URL(location.href), false);
		else asked?.abort();
	});
	/** Before the scene hears it, which would only change the end of an address that is not its own. */
	addEventListener(
		'keydown',
		(event) => {
			if (event.key !== 'Escape' || !front || !screenNow()) return;
			event.preventDefault();
			backToIsland(new URL(`${front.address}#island`, location.href), true);
		},
		{ capture: true }
	);
}
/** The shelves of the front page bring this too. It works once. */
if (!('steps' in document.documentElement.dataset)) {
	document.documentElement.dataset['steps'] = '';
	listen();
}
