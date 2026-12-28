import { Vector3 } from 'three';
import { unpack } from '../lib/waystation/pack.ts';
import type { PlaceId } from '../lib/waystation/places.ts';
import { SET_IDS, type SetId } from '../lib/waystation/sets.ts';
import { FIELD, placeInPicture, SHAPE, SIGNS, standFor, VIEWS, type Point } from '../lib/waystation/views.ts';
import { buildScene, type Resident, type WaystationScene } from './scene.ts';

type ViewName = PlaceId | 'home';
/** The people of these places stand near things that would hide them otherwise. */
const HIDDEN: Partial<Record<ViewName, Resident[]>> = {
	photos: ['nibbit', 'eudora', 'clothingbear', 'mirror'],
	songs: ['nibbit', 'eudora', 'clothingbear', 'fluffalo-spring', 'mirror'],
	items: ['eudora', 'fluffalo-spring', 'housebear', 'nibbit'],
	questions: ['clothingbear', 'mirror']
};
/** Who speaks there. */
const HOST: Record<PlaceId, Resident> = {
	world: 'eudora',
	start: 'nibbit',
	items: 'candlewic',
	furniture: 'housebear',
	fashion: 'clothingbear',
	photos: 'painterbear',
	questions: 'marj',
	songs: 'djbear'
};
export function showFor(scene: WaystationScene, view: ViewName): void {
	for (const [name, resident] of Object.entries(scene.residents)) resident.visible = !(HIDDEN[view] ?? []).some((n) => n === name);
	for (const one of scene.before) one.visible = view === 'home';
	// Close to the camera one of them would be a white disc.
	for (const { light } of scene.lights) light.visible = view === 'home';
	scene.shadowsAgain();
}

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const SLOPE = Math.tan((FIELD * Math.PI) / 360);
const spot = new Vector3();
const FRAME = 1000 / 30;
/** Milliseconds between two pictures: from here on with fewer points, and from here on none of it at all. */
const SLOW = 48;
const STILL = 160;
/** Of the points of the screen, along each side. */
const LEAST = 0.6;

export type World = {
	/** Goes near a place, or back to the whole island. A new wish on the way takes the place of the old one. */
	fly(to: ViewName, milliseconds: number): void;
	/** Puts this set of furniture into the garden. */
	wear(set: SetId): void;
	close(): void;
};

/** So many pictures of the scene are drawn before the still goes away. */
const READY = 3;

/**
 * Draws over the still, in the same frame: `picture` is the box of the whole picture, `frame` the window onto it, which
 * the reader can move sideways. `signs`: they hang in the scene and follow it. `onSlow`: this device draws too slowly even with fewer points.
 */
async function open({ canvas, picture, frame, signs, file, onSlow }: {
	canvas: HTMLCanvasElement;
	picture: HTMLElement;
	frame: HTMLElement;
	signs: Map<PlaceId, HTMLElement>;
	file: string;
	onSlow: () => void;
}): Promise<World> {
	const answer = await fetch(file);
	if (!answer.ok || !answer.body) throw new Error('no scenery');
	const models = unpack(new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
	const scene = await buildScene(canvas, models);

	let ratio = Math.min(devicePixelRatio || 1, 2);
	/** Where the camera stands, what it looks at, and where the window lies on the whole picture. */
	type Stand = { stand: Point; at: Point; left: number; top: number };
	let view: ViewName = 'home';
	let now: Stand | null = null;
	let flight: { from: Stand; since: number; long: number } | null = null;
	/** The camera follows the mouse a little, from -1 to 1. */
	let wish = 0;
	let sway = 0;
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
		// On a high window the words below are high too: the place is nearer, and further up.
		const high = box.seenHigh > box.seenWide;
		const seen = { wide: box.seenWide / box.wide, high: box.seenHigh / box.high };
		const wide = high ? framing.wide * 0.62 : framing.wide;
		const far = Math.hypot(...minus(standFor({ ...framing, wide }, seen), framing.at));
		const at: Point = high ? [framing.narrow ?? framing.at[0], framing.at[1] - 0.33 * far * SLOPE * seen.high, framing.at[2]] : framing.at;
		return { stand: standFor({ ...framing, at, wide }, seen), at, left: (box.wide - box.seenWide) / 2, top: (box.high - box.seenHigh) / 2 };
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
		camera.position.x += sway * (view === 'home' ? 1.6 : 0.15);
		camera.lookAt(...now.at);
		camera.aspect = SHAPE;
		camera.setViewOffset(box.wide, box.high, now.left, now.top, box.seenWide, box.seenHigh);
		camera.updateMatrixWorld();
		if (view !== 'home' || flight) return;
		// The page hangs the signs where they are without a mouse.
		for (const [id, sign] of signs) {
			const { left, top } = placeInPicture(SIGNS[id]);
			spot.set(...SIGNS[id]).project(camera);
			const x = now.left + ((spot.x + 1) / 2) * box.seenWide - (left / 100) * box.wide;
			const y = now.top + ((1 - spot.y) / 2) * box.seenHigh - (top / 100) * box.high;
			sign.style.transform = Math.abs(x) + Math.abs(y) < 0.05 ? '' : `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px)`;
		}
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
		sway += (wish - sway) * Math.min(1, passed / 450);
		scene.drift(time);
		aim(time);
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
	showFor(scene, 'home');
	const wear = (set: SetId) => {
		for (const id of SET_IDS) for (const thing of scene.sets[id]) thing.visible = id === set;
		scene.shadowsAgain();
	};
	wear(SET_IDS[0]!);
	const follow = (event: PointerEvent) => {
		if (event.pointerType === 'mouse') wish = (event.clientX / innerWidth - 0.5) * 2;
	};
	addEventListener('pointermove', follow, { passive: true });
	document.addEventListener('visibilitychange', run);
	run();
	// The still goes away only when the scene can be seen: on a slow device its first pictures take seconds.
	await there;
	return {
		fly(to, long) {
			if (to === view) return;
			flight = now && long > 0 ? { from: now, since: performance.now(), long } : null;
			view = to;
			showFor(scene, to);
			if (to !== 'home') scene.greet(HOST[to]);
		},
		wear,
		close() {
			cancelAnimationFrame(asked);
			document.removeEventListener('visibilitychange', run);
			removeEventListener('pointermove', follow);
			for (const sign of signs.values()) sign.style.transform = '';
			sized.disconnect();
			scene.close();
		}
	};
}
export type OpenWorld = typeof open;
document.querySelector('[data-waystation]')?.dispatchEvent(new CustomEvent('world', { detail: open }));
