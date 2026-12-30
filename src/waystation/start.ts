import { PLACES, type PlaceId } from '../lib/waystation/places.ts';
import type { Box, FromWorld, ToWorld } from './world.ts';

/**
 * The front page works without this: the signs are links to parts of the page itself, and what the residents say is
 * there. This lays the living scene over the picture, where device and line are good enough, and flies to a place that
 * is opened. The address tells which one is open, so going back works as everywhere.
 *
 * The scene is large, and many a reader goes on at once. So nothing of it is asked for before a place is opened, or before
 * the reader stays: until then the picture goes nearer by itself, and the picture of the place follows.
 */
const place = document.querySelector<HTMLElement>('[data-waystation]')!;
const frame = place.querySelector<HTMLElement>('[data-part="frame"]')!;
const picture = place.querySelector<HTMLElement>('[data-part="picture"]')!;
/** Milliseconds of a flight. The words are there long before it ends. */
const LONG = 1000;
/** How often to look whether something lies over the whole scene. */
const LOOK = 400;
/** Milliseconds without a press or a key after which somebody stays. */
const STAYS = 4000;
/** Milliseconds a pointer rests on a sign when it is not only on its way. */
const RESTS = 150;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/** The same as for the pictures. */
const isHigh = matchMedia('(max-aspect-ratio: 1/1)');
/** The thread that draws. */
let world: Worker | null = null;
const wish = (what: ToWorld, ...given: Transferable[]) => world?.postMessage(what, given);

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
	const to = opened();
	// Who does not see the scene yet has the picture of the place by then: it does not go there once more.
	wish({ is: 'fly', to, long: isAlive ? long : 0 });
	nearer?.cancel();
	nearer = undefined;
	if (to === 'home') return;
	complete();
	void arrive(to, long);
};
/** The picture of a place, which comes when it is opened. */
const nearOf = (id: string) => document.getElementById(id)?.querySelector<HTMLImageElement>('.near img');
let nearer: Animation | undefined;
/** The wait for a reader who stays. */
let staying = 0;
/** Without the scene: the picture of the garden goes towards the sign until the one of the place is there. Then the scene may come. */
async function arrive(id: PlaceId, long: number) {
	const [near, sign] = [nearOf(id), place.querySelector<HTMLElement>(`[data-sign="${id}"]`)];
	if (isAlive) return;
	if (!near) return begin();
	clearTimeout(staying);
	near.loading = 'eager';
	if (sign && long > 0 && !calm.matches && !(near.complete && near.naturalWidth > 0)) {
		const transformOrigin = `${sign.offsetLeft}px ${sign.offsetTop}px`;
		nearer = picture.animate([{ transformOrigin }, { transformOrigin, transform: 'scale(1.8)' }], { duration: long, easing: 'ease-out', fill: 'forwards' });
	}
	const mine = nearer;
	await near.decode().catch(() => {});
	mine?.cancel();
	begin();
}
addEventListener('keydown', (event) => {
	if (event.key === 'Escape' && !event.defaultPrevented && opened() !== 'home') location.hash = 'island';
});

type Line = { saveData?: boolean; effectiveType?: string };
const { connection } = navigator as Navigator & { connection?: Line };
const goodEnough = () => !calm.matches && !connection?.saveData && !/2g|3g/.test(connection?.effectiveType ?? '') && 'DecompressionStream' in window && 'OffscreenCanvas' in window;
const { scenery, detail, script } = place.dataset;
/** The choice of the reader. A browser can refuse to keep it: then it holds as long as the page. */
const KEPT = 'scene';
let isOff = false;
try {
	isOff = localStorage.getItem(KEPT) === 'off';
} catch {}

const boxOf = (): Box => {
	const [seen, whole] = [frame.getBoundingClientRect(), picture.getBoundingClientRect()];
	return { wide: whole.width, high: whole.height, left: seen.left - whole.left, top: seen.top - whole.top, seenWide: frame.clientWidth, seenHigh: frame.clientHeight };
};
/** Whether anything of the scene can be seen: nothing is drawn in a hidden tab, or behind what covers the whole window. */
const isSeen = () => {
	if (document.hidden) return false;
	const { left, top, right, bottom } = place.getBoundingClientRect();
	const [w, h] = [Math.min(right, innerWidth) - Math.max(left, 0), Math.min(bottom, innerHeight) - Math.max(top, 0)];
	if (w <= 0 || h <= 0) return false;
	for (const x of [0.1, 0.35, 0.5, 0.65, 0.9])
		for (const y of [0.2, 0.4, 0.6, 0.8]) {
			const there = document.elementFromPoint(Math.max(left, 0) + x * w, Math.max(top, 0) + y * h);
			if (there === place || (there && (frame.contains(there) || there.closest('canvas, .place') === there))) return true;
		}
	return false;
};
const sized = new ResizeObserver(() => wish({ is: 'box', box: boxOf() }));
let looking = 0;
const watch = () => wish({ is: 'seen', seen: isSeen() });
document.addEventListener('visibilitychange', watch);

/** What only a zoom shows is loaded when somebody is about to go near. */
let isAlive = false;
let isComplete = false;
const complete = () => {
	if (!isAlive || isComplete || !detail) return;
	isComplete = true;
	wish({ is: 'complete', file: new URL(detail, location.href).href });
};
/** The picture of a place starts a little before the press ends: when a finger is down, or a pointer rests on the sign. */
const ready = (sign: Element) => {
	const near = !isAlive && !connection?.saveData ? nearOf(sign.getAttribute('data-sign')!) : null;
	if (near) near.loading = 'eager';
	complete();
};
let resting = 0;
const signOf = ({ target }: Event) => (target instanceof Element ? target.closest('[data-sign]') : null);
document.addEventListener('pointerover', (event) => {
	clearTimeout(resting);
	const sign = signOf(event);
	if (sign) resting = window.setTimeout(ready, RESTS, sign);
});
for (const about of ['pointerdown', 'focusin'] as const)
	frame.addEventListener(about, (event) => {
		const sign = signOf(event);
		if (sign) ready(sign);
	});

/** Gives back the memory of the graphics card. The picture is there again. */
function close(): void {
	delete place.dataset.alive;
	sized.disconnect();
	clearInterval(looking);
	world?.terminate();
	world = null;
	isAlive = isComplete = false;
}
function begin(): void {
	if (world || isOff || !scenery || !script || !goodEnough()) return;
	// What was drawn on once from another thread cannot be given away again.
	const old = place.querySelector('canvas')!;
	const canvas = old.cloneNode() as HTMLCanvasElement;
	old.replaceWith(canvas);
	const mine = (world = new Worker(script, { type: 'module' }));
	mine.onerror = close;
	mine.onmessage = ({ data }: MessageEvent<FromWorld>) => {
		if (world !== mine) return;
		if (data === 'over') return close();
		place.dataset.alive = '';
		isAlive = true;
		if (opened() !== 'home') complete();
		looking = window.setInterval(watch, LOOK);
	};
	const thread = canvas.transferControlToOffscreen();
	wish({ is: 'open', canvas: thread, file: new URL(scenery, location.href).href, plan: isHigh.matches ? 'high' : 'wide', box: boxOf(), ratio: Math.min(devicePixelRatio || 1, 2) }, thread);
	show(0);
	sized.observe(frame);
}
addEventListener('hashchange', () => show(LONG));
addEventListener('popstate', () => show(LONG));
show(0);
/** Where a place is open, its picture still comes first. */
const goOn = () => {
	const id = opened();
	if (id === 'home') begin();
	else void arrive(id, 0);
};
/** The reader stays: the page is there, can be seen, and nothing was pressed for a while. */
const stay = () => {
	clearTimeout(staying);
	if (!world && document.readyState === 'complete' && !document.hidden) staying = window.setTimeout(goOn, STAYS);
};
for (const about of ['pointerdown', 'keydown', 'wheel', 'scroll'] as const) addEventListener(about, stay, { passive: true, capture: true });
document.addEventListener('visibilitychange', stay);
if (document.readyState === 'complete') stay();
else addEventListener('load', stay);
// The page may be kept for the way back, and the scene is not.
addEventListener('pagehide', () => (clearTimeout(staying), close()));
addEventListener('pageshow', (event) => event.persisted && stay());
isHigh.addEventListener('change', () => world && (close(), begin()));
calm.addEventListener('change', () => (calm.matches ? close() : stay()));

const button = document.querySelector<HTMLButtonElement>('button[data-scene]');
if (button && scenery && script) {
	button.hidden = false;
	const tell = () => button.setAttribute('aria-pressed', String(isOff));
	tell();
	button.addEventListener('click', () => {
		isOff = !isOff;
		try {
			if (isOff) localStorage.setItem(KEPT, 'off');
			else localStorage.removeItem(KEPT);
		} catch {}
		tell();
		if (isOff) close();
		else begin();
	});
}
