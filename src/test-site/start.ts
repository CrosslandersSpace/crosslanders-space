import type { TEST_WORDS } from '../lib/test-site/words.ts';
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

const button = part('again') as HTMLButtonElement;
button.textContent = m.again;
button.addEventListener('click', async () => {
	button.disabled = true;
	for (const one of await navigator.serviceWorker.getRegistrations()) await one.unregister();
	await forget();
	location.replace(kind === 'broken' ? '/' : location.href);
});
const say = (text: string, wayOut = false) => {
	part('says').textContent = text;
	part('way-out').hidden = !wayOut;
};

/** After that many times of loading the page again in a minute, something else is wrong. */
const ENOUGH = 3;
const COUNT = 'space-test-starts';

async function start(): Promise<void> {
	if (!('serviceWorker' in navigator)) return say(m.unsupported);
	say(m.loading);
	let registered: ServiceWorkerRegistration;
	try {
		registered = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
	} catch (error) {
		// A private window can have service workers and refuse them.
		return error instanceof DOMException && ['SecurityError', 'NotSupportedError', 'InvalidStateError'].includes(error.name) ? say(m.unsupported) : say(m.broken, true);
	}
	// Also when there is a worker already: this page is then its answer to something that it could not do, and a newer one can.
	if (registered.active) await registered.update();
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
	const starts = (JSON.parse(sessionStorage.getItem(COUNT) ?? '[]') as number[]).filter((at) => now - at < 60_000);
	if (starts.length >= ENOUGH) {
		sessionStorage.removeItem(COUNT);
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
