import type { PlanId } from '../lib/waystation/garden.ts';
import { isHosted } from '../lib/waystation/places.ts';
import { HOST, type Point, SHAPE, standFor, type ViewName, viewOf } from '../lib/waystation/views.ts';
import { fetchPack } from './fetch.ts';
import { askToDraw, buildScene } from './scene.ts';
import { finest, sharpness } from './sharpness.ts';

/**
 * The living scene, in a thread of its own: building it and telling the graphics card about it takes seconds on a weak
 * device, and the page answers meanwhile. start.ts has the page and says what is to be seen.
 */

/** In points of the page: the whole picture, and the window onto it. */
export type Box = { wide: number; high: number; left: number; top: number; seenWide: number; seenHigh: number };
export type ToWorld =
	/** `ratio`: points of the screen for each point of the page. */
	| { is: 'open'; canvas: OffscreenCanvas; file: string; plan: PlanId; box: Box; ratio: number }
	| { is: 'box'; box: Box }
	/** Goes near a place, or back to the whole garden. A new wish on the way takes the place of the old one. */
	| { is: 'fly'; to: ViewName; long: number }
	/** Loads what is seen from near, and what the residents do then. */
	| { is: 'complete'; file: string }
	/** Whether anybody can see it. */
	| { is: 'seen'; seen: boolean };
/** `ready`: the picture can go away. `over`: it is not possible here, or too slow. */
export type FromWorld = 'ready' | 'over';

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** So many pictures of the scene are drawn before the still goes away. */
const READY = 3;

const tell = (what: FromWorld) => postMessage(what);

async function open({ canvas, file, plan, box: first, ratio: screen }: Extract<ToWorld, { is: 'open' }>) {
	const wishes: ToWorld[] = [];
	take = (wish) => void wishes.push(wish);
	// Before the models are fetched, which would be for nothing.
	askToDraw(canvas);
	const models = fetchPack(file, 'low');
	// If the scene is not possible here, nobody waits for them any more.
	models.catch(() => {});
	const scene = await buildScene(canvas, models, plan);

	let box = first;
	/** At rest only what moves is drawn anew, so it can be finer than the screen there. On the way all is, thirty times a second. */
	const paces = () => {
		const most = finest(box.seenWide, box.seenHigh);
		return { rest: sharpness(most, true), way: sharpness(Math.min(most, screen), false) };
	};
	let pace = paces();
	/** Where the camera stands, what it looks at, and where the window lies on the whole picture. */
	type Stand = { stand: Point; at: Point; left: number; top: number };
	let view: ViewName = 'home';
	let now: Stand | null = null;
	let flight: { from: Stand; since: number; long: number } | null = null;
	let isSeen = true;
	let last = 0;
	let asked = 0;
	let drawn = 0;

	const fit = () => {
		if (box.seenWide > 0 && box.seenHigh > 0) scene.size(box.seenWide, box.seenHigh, (flight ? pace.way : pace.rest).ratio, screen);
	};
	const standOf = (name: ViewName): Stand => {
		const framing = viewOf(plan, name);
		if (name === 'home') return { stand: standFor(framing, SHAPE[plan]), at: framing.at, left: box.left, top: box.top };
		const seen = { wide: box.seenWide / box.wide, high: box.seenHigh / box.high };
		return { stand: standFor(framing, SHAPE[plan], seen), at: framing.at, left: (box.wide - box.seenWide) / 2, top: (box.high - box.seenHigh) / 2 };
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
		camera.aspect = SHAPE[plan];
		camera.setViewOffset(box.wide, box.high, now.left, now.top, box.seenWide, box.seenHigh);
		camera.updateMatrixWorld();
	};
	/** A new size empties the canvas. It is drawn again at once, or the page would flash. */
	const drawAgain = () => {
		fit();
		aim(performance.now());
		scene.draw();
	};
	const step = (time: number) => {
		asked = requestAnimationFrame(step);
		const mine = flight ? pace.way : pace.rest;
		if (time - last < mine.pause - 3) return;
		const passed = Math.min(time - last, 200);
		last = time;
		aim(time);
		if (mine === pace.way && !flight && pace.way.ratio !== pace.rest.ratio) fit();
		// After the camera: whoever is spoken to looks at it.
		scene.drift(time);
		scene.draw();
		if (drawn < READY && ++drawn === READY) {
			// More pictures on top would only make the first ones later.
			cancelAnimationFrame(asked);
			void scene.finished().then(() => (tell('ready'), run()));
			return;
		}
		const said = mine.after(passed);
		if (said === 'other') drawAgain();
		else if (said === 'too slow') tell('over');
	};
	const run = () => {
		cancelAnimationFrame(asked);
		if (!isSeen) return;
		last = performance.now();
		asked = requestAnimationFrame(step);
	};
	const obey = (wish: ToWorld) => {
		if (wish.is === 'box') {
			const isSame = wish.box.seenWide === box.seenWide && wish.box.seenHigh === box.seenHigh;
			box = wish.box;
			if (isSame) return;
			pace = paces();
			drawAgain();
		} else if (wish.is === 'fly') {
			const { to, long } = wish;
			if (to === view) return;
			flight = now && long > 0 ? { from: now, since: performance.now(), long } : null;
			view = to;
			if (flight && pace.way.ratio !== pace.rest.ratio) drawAgain();
			const { stand, at } = standOf(to);
			scene.clear(to === 'home' ? null : stand, at);
			scene.meet(isHosted(to) ? HOST[to] : null);
		} else if (wish.is === 'complete') {
			// Without it the scene stays as it is.
			fetchPack(wish.file, 'low').then((pack) => scene.complete(pack)).catch(() => {});
		} else if (wish.is === 'seen' && wish.seen !== isSeen) {
			isSeen = wish.seen;
			run();
		}
	};
	fit();
	aim(performance.now());
	await scene.compiled();
	take = obey;
	for (const wish of wishes) obey(wish);
	run();
}

let take = (wish: ToWorld): void => {
	if (wish.is === 'open') open(wish).catch(() => tell('over'));
};
addEventListener('message', ({ data }: MessageEvent<ToWorld>) => take(data));
