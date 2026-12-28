import { unpack } from '../lib/waystation/pack.ts';
import type { PlaceId } from '../lib/waystation/places.ts';
import type { SetId } from '../lib/waystation/sets.ts';
import { onWindow, SHAPE, standFor, VIEWS, type Point } from '../lib/waystation/views.ts';
import { kept } from '../viewer/files.ts';
import { buildScene, type Resident, type WaystationScene } from './scene.ts';

export type ViewName = PlaceId | 'home';
/** Who speaks there. */
export const HOST: Record<PlaceId, Resident> = {
	world: 'eudora',
	start: 'nibbit',
	items: 'candlewic',
	furniture: 'housebear',
	fashion: 'clothingbear',
	photos: 'painterbear',
	questions: 'marj',
	songs: 'djbear'
};

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const FRAME = 1000 / 30;
/** Milliseconds between two pictures: from here on with fewer points, and from here on none of it at all. */
const SLOW = 48;
const STILL = 160;
/** Of the points of the screen, along each side. */
const LEAST = 0.6;

export type World = {
	/** Goes near a place, or back to the whole island. A new wish on the way takes the place of the old one. */
	fly(to: ViewName, milliseconds: number): void;
	/** Loads what is seen from near, and what the residents do then. */
	complete(file: string): Promise<void>;
	/** Puts this set of furniture into the garden, and loads it when it is asked for the first time. Of several wishes the last one counts. False: another one came, or it did not. */
	furnish(set: SetId, file: string | null): Promise<boolean>;
	close(): void;
};

/** One file with many models. */
export async function fetchPack(file: string, priority: RequestPriority = 'auto') {
	const answer = await fetch(file, { priority });
	if (!answer.ok || !answer.body) throw new Error('no pack');
	return unpack(new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
}

/** So many pictures of the scene are drawn before the still goes away. */
const READY = 3;

/**
 * Draws over the still, in the same frame: `picture` is the box of the whole picture, `frame` the window onto it, which
 * the reader can move sideways. `onSlow`: this device draws too slowly even with fewer points.
 */
async function open({ canvas, picture, frame, file, onSlow }: {
	canvas: HTMLCanvasElement;
	picture: HTMLElement;
	frame: HTMLElement;
	file: string;
	onSlow: () => void;
}): Promise<World> {
	const packs = new Map<string, ReturnType<typeof fetchPack>>();
	let wanted = 0;
	const scene = await buildScene(canvas, await fetchPack(file));

	let ratio = Math.min(devicePixelRatio || 1, 2);
	/** Where the camera stands, what it looks at, and where the window lies on the whole picture. */
	type Stand = { stand: Point; at: Point; left: number; top: number };
	let view: ViewName = 'home';
	let now: Stand | null = null;
	let flight: { from: Stand; since: number; long: number } | null = null;
	let last = 0;
	let waited = FRAME;
	let count = 0;
	let asked = 0;
	let drawn = 0;
	let ready = () => {};
	const there = new Promise<void>((done) => (ready = done));
	const box = { wide: 1, high: 1, seenWide: 1, seenHigh: 1 };
	const fit = () => {
		Object.assign(box, { wide: picture.clientWidth, high: picture.clientHeight, seenWide: frame.clientWidth, seenHigh: frame.clientHeight });
		if (box.seenWide > 0 && box.seenHigh > 0) scene.size(box.seenWide, box.seenHigh, ratio);
	};
	const standOf = (name: ViewName): Stand => {
		const framing = VIEWS[name];
		if (name === 'home') {
			const [seen, whole] = [frame.getBoundingClientRect(), picture.getBoundingClientRect()];
			return { stand: standFor(framing), at: framing.at, left: seen.left - whole.left, top: seen.top - whole.top };
		}
		const seen = { wide: box.seenWide / box.wide, high: box.seenHigh / box.high };
		const near = onWindow(framing, box.seenHigh > box.seenWide);
		return { stand: standFor(near, seen), at: near.at, left: (box.wide - box.seenWide) / 2, top: (box.high - box.seenHigh) / 2 };
	};
	const aim = (time: number) => {
		const to = standOf(view);
		const k = flight ? Math.min(1, Math.max(0, (time - flight.since) / flight.long)) : 1;
		const t = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
		const from = flight?.from ?? to;
		now = { stand: mix(from.stand, to.stand, t), at: mix(from.at, to.at, t), left: from.left + (to.left - from.left) * t, top: from.top + (to.top - from.top) * t };
		if (k === 1) flight = null;
		const { camera } = scene;
		camera.position.set(...now.stand);
		camera.lookAt(...now.at);
		camera.aspect = SHAPE;
		camera.setViewOffset(box.wide, box.high, now.left, now.top, box.seenWide, box.seenHigh);
		camera.updateMatrixWorld();
	};
	/** A new size empties the canvas. It is drawn again before anybody sees it, or the page would flash. */
	const drawAgain = () => {
		fit();
		aim(performance.now());
		scene.draw();
	};
	const step = (time: number) => {
		asked = requestAnimationFrame(step);
		if (time - last < FRAME - 3) return;
		const passed = Math.min(time - last, 200);
		last = time;
		aim(time);
		// After the camera: whoever is spoken to looks at it.
		scene.drift(time);
		scene.draw();
		if (drawn < READY && ++drawn === READY) {
			// More pictures on top would only make the first ones later.
			cancelAnimationFrame(asked);
			void scene.finished().then(() => (ready(), run()));
			return;
		}
		waited = waited * 0.9 + passed * 0.1;
		if (++count < 30 || waited < SLOW) return;
		if (ratio > LEAST) {
			ratio = Math.max(LEAST, ratio * 0.8);
			count = 0;
			waited = FRAME;
			drawAgain();
			return;
		}
		// Other programs can make a good computer slow for a while: the scene goes only where it hardly moves for long.
		if (waited < STILL) count = 0;
		else if (count > 90) onSlow();
	};
	const run = () => {
		cancelAnimationFrame(asked);
		// Nobody sees it: nothing is drawn.
		if (!document.hidden) {
			last = performance.now();
			asked = requestAnimationFrame(step);
		}
	};
	const sized = new ResizeObserver(drawAgain);
	sized.observe(frame);
	fit();
	aim(performance.now());
	await scene.compiled();
	document.addEventListener('visibilitychange', run);
	run();
	// The still goes away only when the scene can be seen: on a slow device its first pictures take seconds.
	await there;
	return {
		fly(to, long) {
			if (to === view) return;
			flight = now && long > 0 ? { from: now, since: performance.now(), long } : null;
			view = to;
			const { stand, at } = standOf(to);
			scene.clear(to === 'home' ? null : stand, at);
			scene.meet(to === 'home' ? null : HOST[to]);
		},
		complete: async (path) => scene.complete(await fetchPack(path, 'low')),
		async furnish(set, path) {
			const mine = ++wanted;
			try {
				return await scene.furnish(set, path ? await kept(packs, path, () => fetchPack(path)) : null, () => mine === wanted);
			} catch {
				return false;
			}
		},
		close() {
			wanted++;
			cancelAnimationFrame(asked);
			document.removeEventListener('visibilitychange', run);
			sized.disconnect();
			scene.close();
		}
	};
}
export type OpenWorld = typeof open;
document.querySelector('[data-waystation]')?.dispatchEvent(new CustomEvent('world', { detail: open }));
