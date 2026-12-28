import type { TEST_WORDS } from '../lib/test-site/words.ts';
import { patiently, Refused, unlessRefused } from './again.ts';
import { forget } from './ours.ts';

/**
 * The only page that comes from the network. `start`: any address, until the worker answers it. `broken`: the way out,
 * which the worker never answers itself. `paused`: the site is off.
 */
type Kind = 'start' | 'broken' | 'paused';
const kind = document.documentElement.dataset.kind as Kind;
const words = JSON.parse(document.getElementById('words')!.textContent!) as typeof TEST_WORDS;

const known = Object.keys(words) as (keyof typeof words)[];
const language =
	known.find((l) => l === location.pathname.split('/')[1]) ??
	navigator.languages.flatMap((wanted) => known.find((l) => l === wanted) ?? known.find((l) => l.split('-')[0] === wanted.split('-')[0]) ?? [])[0] ??
	'en';
const m = words[language];
const part = (name: string) => document.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
document.documentElement.lang = language;
part('mark').textContent = m.mark;
part('note').textContent = m.note;
part('again-note').textContent = m.againNote;

/** What is stored is complete and does not work, so that the next try must not start with it. */
let spoilt = kind === 'broken';
const button = part('again') as HTMLButtonElement;
button.textContent = m.again;
button.addEventListener('click', async () => {
	button.disabled = true;
	for (const one of await navigator.serviceWorker.getRegistrations()) await one.unregister();
	if (spoilt) await forget();
	location.replace(kind === 'broken' ? '/' : location.href);
});
const say = (text: string, wayOut = false) => {
	part('says').textContent = text;
	part('way-out').hidden = !wayOut;
};

/** After that many times of loading the page again within `LATELY`, something else is wrong than the connection. */
const ENOUGH = 3;
const LATELY = 5 * 60_000;
const COUNT = 'space-test-starts';

async function start(): Promise<void> {
	if (!('serviceWorker' in navigator)) return say(m.unsupported);
	say(m.loading);
	// From the worker, and from this page about the worker itself.
	navigator.serviceWorker.addEventListener('message', ({ data }) => data === 'dropped' && say(m.trying));
	navigator.serviceWorker.startMessages();
	const dropped = () => void navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: 'dropped' }));
	const register = () => navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
	const scriptComes = async () => (await fetch('/sw.js', { cache: 'no-store' })).arrayBuffer();
	let registered: ServiceWorkerRegistration;
	try {
		registered = await patiently(() => unlessRefused(register, scriptComes), dropped);
	} catch (error) {
		// A private window or the browser inside an app can have service workers and refuse them. Trying again does not help.
		return error instanceof Refused ? say(m.unsupported) : say(m.broken, true);
	}
	// Also when there is a worker already: this page is then its answer to something that it could not do, and a newer one can.
	if (registered.active) await patiently(() => registered.update(), dropped);
	const coming = registered.installing ?? registered.waiting;
	if (coming) {
		const end = await new Promise<ServiceWorkerState>((resolve) => {
			const look = () => (coming.state === 'activated' || coming.state === 'redundant') && resolve(coming.state);
			coming.addEventListener('statechange', look);
			look();
		});
		if (end === 'redundant' && !registered.active) return say(m.broken, true);
	}
	await navigator.serviceWorker.ready;
	const now = Date.now();
	const starts = (JSON.parse(sessionStorage.getItem(COUNT) ?? '[]') as number[]).filter((at) => now - at < LATELY);
	if (starts.length >= ENOUGH) {
		sessionStorage.removeItem(COUNT);
		spoilt = true;
		return say(m.broken, true);
	}
	sessionStorage.setItem(COUNT, JSON.stringify([...starts, now]));
	location.reload();
}

if (kind === 'start') void start().catch(() => say(m.broken, true));
else {
	say(kind === 'paused' ? m.paused : m.broken, kind === 'broken');
	if (kind === 'paused' && 'caches' in window) void forget();
}
