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

/** After that many times of loading the page again, something else is wrong. */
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
	const coming = registered.installing ?? registered.waiting;
	if (!registered.active && coming) {
		const lost = new Promise<boolean>((resolve) => coming.addEventListener('statechange', () => coming.state === 'redundant' && resolve(true)));
		if (await Promise.race([lost, navigator.serviceWorker.ready.then(() => false)])) return say(m.broken, true);
	}
	await navigator.serviceWorker.ready;
	const starts = Number(sessionStorage.getItem(COUNT) ?? 0) + 1;
	if (starts > ENOUGH) {
		sessionStorage.removeItem(COUNT);
		return say(m.broken, true);
	}
	sessionStorage.setItem(COUNT, String(starts));
	location.reload();
}

if (kind === 'start') void start().catch(() => say(m.broken, true));
else {
	say(kind === 'paused' ? m.paused : m.broken, kind === 'broken');
	if (kind === 'paused' && 'caches' in window) void forget();
}
