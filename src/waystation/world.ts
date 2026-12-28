import { unpack } from '../lib/waystation/pack.ts';
import type { PlaceId } from '../lib/waystation/places.ts';
import { SHAPE, standFor, VIEWS, type Point } from '../lib/waystation/views.ts';
import { buildScene, type Resident, type WaystationScene } from './scene.ts';

type ViewName = PlaceId | 'home';
/** The people of these places stand near things that would hide them otherwise. */
const HIDDEN: Partial<Record<ViewName, Resident[]>> = {
	photos: ['nibbit', 'eudora', 'clothingbear', 'mirror'],
	songs: ['nibbit', 'eudora', 'clothingbear', 'fluffalo-spring', 'mirror'],
	items: ['eudora', 'fluffalo-spring', 'housebear', 'nibbit'],
	questions: ['clothingbear', 'mirror']
};
export function showFor(scene: WaystationScene, view: ViewName): void {
	for (const [name, resident] of Object.entries(scene.residents)) resident.visible = !(HIDDEN[view] ?? []).some((n) => n === name);
	for (const one of scene.before) one.visible = view === 'home';
	// Close to the camera one of them would be a white disc.
	for (const { light } of scene.lights) light.visible = view === 'home';
	scene.shadowsAgain();
}

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const FRAME = 1000 / 30;

export type World = {
	/** Goes near a place. Resolves when it is there. */
	fly(to: PlaceId, milliseconds: number): Promise<void>;
	home(): void;
	close(): void;
};

/** So many pictures of the scene are drawn before the still goes away. */
const READY = 3;

/**
 * Draws over the still, in the same frame: `picture` is the box of the whole picture, `frame` the window onto it, which
 * the reader can move sideways. `onSlow`: this device draws too slowly even with fewer points.
 */
async function open({ canvas, picture, frame, file, onSlow }: { canvas: HTMLCanvasElement; picture: HTMLElement; frame: HTMLElement; file: string; onSlow: () => void }): Promise<World> {
	const answer = await fetch(file);
	if (!answer.ok || !answer.body) throw new Error('no scenery');
	const models = unpack(new Uint8Array(await new Response(answer.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()));
	const scene = await buildScene(canvas, models);

	let ratio = Math.min(devicePixelRatio || 1, 2);
	let flight: { to: PlaceId; from: number; long: number; done: () => void } | null = null;
	let near = 0;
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
	const aim = () => {
		const { home } = VIEWS;
		const to = flight ? VIEWS[flight.to] : home;
		const t = flight ? near : 0;
		const stand = mix(standFor(home), standFor(to, { wide: box.seenWide / box.wide, high: box.seenHigh / box.high }), t);
		const { camera } = scene;
		camera.position.set(...stand);
		camera.lookAt(...mix(home.at, to.at, t));
		camera.aspect = SHAPE;
		const [seen, whole] = [frame.getBoundingClientRect(), picture.getBoundingClientRect()];
		const [left, top] = [seen.left - whole.left, seen.top - whole.top];
		const middle = [(box.wide - box.seenWide) / 2, (box.high - box.seenHigh) / 2] as const;
		camera.setViewOffset(box.wide, box.high, left + (middle[0] - left) * t, top + (middle[1] - top) * t, box.seenWide, box.seenHigh);
	};
	const step = (time: number) => {
		asked = requestAnimationFrame(step);
		if (time - last < FRAME - 3) return;
		const passed = Math.min(time - last, 200);
		last = time;
		if (flight) {
			const k = Math.min(1, (time - flight.from) / flight.long);
			near = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
			if (k === 1) flight.done();
		}
		scene.drift(time);
		aim();
		scene.draw();
		if (drawn < READY && ++drawn === READY) {
			scene.finished();
			ready();
		}
		waited = waited * 0.9 + passed * 0.1;
		if (++count < 30 || waited < 48) return;
		count = 0;
		waited = FRAME;
		if (ratio <= 0.75) return onSlow();
		ratio = Math.max(0.75, ratio * 0.8);
		fit();
	};
	const run = () => {
		cancelAnimationFrame(asked);
		// Nobody sees it: nothing is drawn.
		if (!document.hidden) {
			last = performance.now();
			asked = requestAnimationFrame(step);
		}
	};
	// A new size empties the canvas: it is drawn again at once.
	const sized = new ResizeObserver(() => {
		fit();
		aim();
		scene.draw();
	});
	sized.observe(frame);
	fit();
	showFor(scene, 'home');
	document.addEventListener('visibilitychange', run);
	run();
	// The still goes away only when the scene can be seen: on a slow device its first pictures take seconds.
	await there;
	return {
		fly: (to, long) =>
			new Promise((done) => {
				showFor(scene, to);
				flight = { to, from: performance.now(), long, done };
			}),
		home() {
			flight = null;
			near = 0;
			showFor(scene, 'home');
			run();
		},
		close() {
			cancelAnimationFrame(asked);
			document.removeEventListener('visibilitychange', run);
			sized.disconnect();
			scene.close();
		}
	};
}
export type OpenWorld = typeof open;
document.querySelector('[data-waystation]')?.dispatchEvent(new CustomEvent('world', { detail: open }));
