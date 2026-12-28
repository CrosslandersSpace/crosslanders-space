import { PLACES, type PlaceId } from '../lib/waystation/places.ts';
import type { SetId } from '../lib/waystation/sets.ts';
import type { OpenWorld, World } from './world.ts';

/**
 * The front page works without this: the signs are links to parts of the page itself, and what the residents say is
 * there. This lays the living scene over the picture, where device and line are good enough, and flies to a place that
 * is opened. The address tells which one is open, so going back works as everywhere.
 */
const place = document.querySelector<HTMLElement>('[data-waystation]')!;
const frame = place.querySelector<HTMLElement>('[data-part="frame"]')!;
const picture = place.querySelector<HTMLElement>('[data-part="picture"]')!;
const canvas = place.querySelector<HTMLCanvasElement>('canvas')!;
/** Milliseconds of a flight. The words are there long before it ends. */
const LONG = 1000;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let world: World | null = null;

if (frame.scrollLeft === 0) frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;

const opened = (): PlaceId | 'home' => {
	const name = location.hash.slice(1).split('-')[0];
	// A step deeper has the address of its page, and the scene stays.
	const path = location.pathname.split('/').slice(2).join('/');
	return PLACES.find((p) => p.id === name || (name === '' && p.path === path))?.id ?? 'home';
};
const show = (long: number) => {
	for (const link of place.querySelectorAll<HTMLAnchorElement>('[data-ask]')) {
		if (link.hash === location.hash) link.setAttribute('aria-current', 'true');
		else link.removeAttribute('aria-current');
	}
	world?.fly(opened(), long);
};
addEventListener('hashchange', () => show(LONG));
addEventListener('popstate', () => show(LONG));
addEventListener('keydown', (event) => {
	if (event.key === 'Escape' && !event.defaultPrevented && opened() !== 'home') location.hash = 'island';
});
/** The buttons of a place that change what stands there. `choices` are written on the page. */
type Choice = { id: SetId; name: string; path: string | null };
const swaps = [...place.querySelectorAll<HTMLElement>('[data-choices]')].map((swap) => ({ swap, choices: JSON.parse(swap.dataset.choices!) as Choice[], now: 0, wish: 0, asked: 0 }));
for (const one of swaps) {
	const { swap, choices } = one;
	swap.addEventListener('click', async (event) => {
		const step = Number((event.target as Element).closest<HTMLElement>('[data-step]')?.dataset.step);
		if (!step || !world) return;
		const mine = ++one.asked;
		const wish = (one.wish = (one.wish + step + choices.length) % choices.length);
		const { id, name, path } = choices[wish]!;
		swap.setAttribute('aria-busy', 'true');
		const isOn = await world.furnish(id, path);
		// Another one is on its way.
		if (one.asked !== mine) return;
		swap.removeAttribute('aria-busy');
		if (!isOn) return void (one.wish = one.now);
		one.now = wish;
		swap.querySelector('[data-part="name"]')!.textContent = name;
	});
}
show(0);

type Line = { saveData?: boolean; effectiveType?: string };
const { connection, deviceMemory } = navigator as Navigator & { connection?: Line; deviceMemory?: number };
const goodEnough = () => !calm.matches && !connection?.saveData && !/2g|3g/.test(connection?.effectiveType ?? '') && (deviceMemory ?? 4) >= 4 && 'DecompressionStream' in window;
const { scenery, detail, script } = place.dataset;
if (scenery && script && goodEnough()) {
	place.addEventListener('world', (event) => {
		const open = (event as CustomEvent<OpenWorld>).detail;
		const back = () => {
			delete place.dataset.alive;
			for (const { swap } of swaps) swap.hidden = true;
			world?.close();
			world = null;
		};
		void open({ canvas, picture, frame, file: scenery, onSlow: back }).then(
			(made) => {
				world = made;
				show(0);
				for (const { swap } of swaps) swap.hidden = false;
				place.dataset.alive = '';
				// Without it the scene stays as it is.
				if (detail) made.complete(detail).catch(() => {});
			},
			// The picture stays.
			() => {}
		);
	});
	const bring = () => {
		const element = document.createElement('script');
		element.type = 'module';
		element.src = script;
		document.head.append(element);
	};
	const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(bring, { timeout: 2000 }) : setTimeout(bring, 200));
	if (document.readyState === 'complete') idle();
	else addEventListener('load', idle, { once: true });
}
