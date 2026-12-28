import type { PlaceId } from '../lib/waystation/places.ts';
import type { OpenWorld, World } from './world.ts';

/**
 * The front page works without this: a picture with links. This brings the reader nearer to a place before its page
 * opens, and puts the living scene over the picture where device and line are good enough.
 */
const place = document.querySelector<HTMLElement>('[data-waystation]')!;
const frame = place.querySelector<HTMLElement>('[data-part="frame"]')!;
const picture = place.querySelector<HTMLElement>('[data-part="picture"]')!;
const canvas = place.querySelector<HTMLCanvasElement>('canvas')!;
/** Milliseconds until the page of a place is asked for. */
const NEARER = 620;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let world: World | null = null;
let leaving = false;

if (frame.scrollLeft === 0) frame.scrollLeft = (frame.scrollWidth - frame.clientWidth) / 2;

const leave = (address: string) => {
	leaving = false;
	location.href = address;
};
place.addEventListener('click', (event) => {
	const link = (event.target as Element).closest<HTMLAnchorElement>('a[data-place]');
	// A new tab or window, and whoever wants no movement: as every link.
	if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || calm.matches) return;
	event.preventDefault();
	// Pressed again: at once.
	if (leaving) return leave(link.href);
	leaving = true;
	place.dataset.near = link.dataset.place;
	const to = link.dataset.place as PlaceId;
	// With a limit of its own, so that nothing the scene does can keep a page from opening.
	const late = setTimeout(() => leave(link.href), NEARER + 200);
	const there = world ? world.fly(to, NEARER) : new Promise<void>((done) => setTimeout(done, NEARER / 2));
	void there.then(() => {
		clearTimeout(late);
		if (leaving) leave(link.href);
	});
});
addEventListener('pageshow', ({ persisted }) => {
	if (!persisted) return;
	leaving = false;
	delete place.dataset.near;
	world?.home();
});

type Line = { saveData?: boolean; effectiveType?: string };
const { connection, deviceMemory } = navigator as Navigator & { connection?: Line; deviceMemory?: number };
const goodEnough = () => !calm.matches && !connection?.saveData && !/2g|3g/.test(connection?.effectiveType ?? '') && (deviceMemory ?? 4) >= 4 && 'DecompressionStream' in window;
const { scenery, script } = place.dataset;
if (scenery && script && goodEnough()) {
	place.addEventListener('world', (event) => {
		const open = (event as CustomEvent<OpenWorld>).detail;
		const back = () => {
			delete place.dataset.alive;
			world?.close();
			world = null;
		};
		void open({ canvas, picture, frame, file: scenery, onSlow: back }).then(
			(opened) => {
				world = opened;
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
