import { PLACES, type PlaceId } from '../lib/waystation/places.ts';
import { SET_IDS, SET_NAMES } from '../lib/waystation/sets.ts';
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
const swap = place.querySelector<HTMLElement>('[data-part="swap"]')!;
const signs = new Map([...picture.querySelectorAll<HTMLElement>('[data-sign]')].map((sign) => [sign.dataset.sign as PlaceId, sign]));
/** Milliseconds of a flight. The words are there long before it ends. */
const LONG = 1000;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let world: World | null = null;
let set = 0;

if (frame.scrollLeft === 0) frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;

const opened = (): PlaceId | 'home' => {
	const name = location.hash.slice(1).split('-')[0];
	return PLACES.find(({ id }) => id === name)?.id ?? 'home';
};
const show = (long: number) => {
	for (const link of place.querySelectorAll<HTMLAnchorElement>('[data-ask]')) {
		if (link.hash === location.hash) link.setAttribute('aria-current', 'true');
		else link.removeAttribute('aria-current');
	}
	world?.fly(opened(), long);
};
addEventListener('hashchange', () => show(LONG));
addEventListener('keydown', (event) => {
	if (event.key === 'Escape' && !event.defaultPrevented && opened() !== 'home') location.hash = 'island';
});
swap.addEventListener('click', (event) => {
	const step = Number((event.target as Element).closest<HTMLElement>('[data-step]')?.dataset.step);
	if (!step) return;
	set = (set + step + SET_IDS.length) % SET_IDS.length;
	const id = SET_IDS[set]!;
	world?.wear(id);
	swap.querySelector('[data-part="set"]')!.textContent = SET_NAMES[id][swap.dataset.language === 'ja' ? 'ja' : 'en'];
});
show(0);

type Line = { saveData?: boolean; effectiveType?: string };
const { connection, deviceMemory } = navigator as Navigator & { connection?: Line; deviceMemory?: number };
const goodEnough = () => !calm.matches && !connection?.saveData && !/2g|3g/.test(connection?.effectiveType ?? '') && (deviceMemory ?? 4) >= 4 && 'DecompressionStream' in window;
const { scenery, script } = place.dataset;
if (scenery && script && goodEnough()) {
	place.addEventListener('world', (event) => {
		const open = (event as CustomEvent<OpenWorld>).detail;
		const back = () => {
			delete place.dataset.alive;
			swap.hidden = true;
			world?.close();
			world = null;
		};
		void open({ canvas, picture, frame, signs, file: scenery, onSlow: back }).then(
			(made) => {
				world = made;
				show(0);
				swap.hidden = false;
				place.dataset.alive = '';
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
