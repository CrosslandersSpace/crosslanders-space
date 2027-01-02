/** The picture of the viewer as it stands on the screen, and where its camera sees a point. */
import { PerspectiveCamera, Vector3 } from 'three';
import { START } from '../../src/lib/models/scene.ts';
import type { Tab } from './browser.ts';

/** What lies over the picture is no part of it. */
const SIGNS = `document.querySelectorAll('[data-model] .steps, [data-model] .zooms, [data-model] .window [data-part=size]')`;
const CANVAS = `document.querySelector('[data-model] canvas')`;
export type Picture = { width: number; height: number; points: Uint8Array };
export const look = async (tab: Tab, canvas = CANVAS): Promise<Picture> => {
	await tab.until(`'still' in ${canvas}.dataset`);
	const clip = await tab.run<object>(`(${canvas}.scrollIntoView(), (({ x, y, width, height }) => ({ x: x + scrollX, y: y + scrollY, width: Math.floor(width), height: Math.floor(height), scale: 1 }))(${canvas}.getBoundingClientRect()))`);
	await tab.run(`${SIGNS}.forEach((e) => e.style.setProperty('visibility', 'hidden'))`);
	await tab.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
	const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip });
	await tab.run(`${SIGNS}.forEach((e) => e.style.removeProperty('visibility'))`);
	const { width, height, points } = await tab.run<{ width: number; height: number; points: string }>(`(async () => {
		const picture = await createImageBitmap(new Blob([Uint8Array.from(atob('${data as string}'), (c) => c.charCodeAt(0))]));
		const place = new OffscreenCanvas(picture.width, picture.height).getContext('2d');
		place.drawImage(picture, 0, 0);
		const { data } = place.getImageData(0, 0, picture.width, picture.height);
		let points = '';
		for (let i = 0; i < data.length; i += 8192) points += String.fromCharCode(...data.subarray(i, i + 8192));
		return { width: picture.width, height: picture.height, points: btoa(points) };
	})()`);
	return { width, height, points: new Uint8Array(Buffer.from(points, 'base64')) };
};
/** The brightest point in a part of the picture, given as shares of it. */
export const brightest = ({ width, height, points }: Picture, [fromX, toX]: readonly [number, number], [fromY, toY]: readonly [number, number]) => {
	let most = 0;
	for (let y = Math.floor(height * fromY); y < height * toY; y++) for (let x = Math.floor(width * fromX); x < width * toX; x++) most = Math.max(most, points[(y * width + x) * 4]! + points[(y * width + x) * 4 + 1]! + points[(y * width + x) * 4 + 2]!);
	return most / 3;
};
export const rgb = ({ width, points }: Picture, x: number, y: number) => [...points.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)] as [number, number, number];

/** From the tiles in the scene of the front page. */
export const openItem = async (tab: Tab, address: string) => {
	const tile = `document.querySelector('#items [data-pane="list"] a[href^="${address}?"]')`;
	await tab.until(`Boolean(${tile})`);
	await tab.run(`${tile}.click()`);
	await tab.until(`location.pathname === '${address}' && Boolean(document.querySelector('#items [data-pane="facts"]')?.checkVisibility())`);
};
/** A machine with a graphics card, or without one, whatever this one has. `named`: the browser has no caveat, and only the name tells that the processor draws. */
export const card = (there: boolean | 'named') => `(() => {
	const { getParameter } = WebGL2RenderingContext.prototype;
	WebGL2RenderingContext.prototype.getParameter = function (what) {
		return what === 0x9246 ? ${there === true ? "'a card'" : "'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device), SwiftShader driver)'"} : getParameter.call(this, what);
	};
	const real = HTMLCanvasElement.prototype.getContext;
	HTMLCanvasElement.prototype.getContext = function (kind, { failIfMajorPerformanceCaveat, ...how } = {}) {
		return failIfMajorPerformanceCaveat && ${there === false} ? null : real.call(this, kind, how);
	};
})()`;
/** The model, however it comes: on the screen of the items by itself, elsewhere after a press. */
export const openModel = async (tab: Tab) => {
	const open = `document.querySelector('[data-model] [data-part="open"]')`;
	const there = `(${CANVAS}?.checkVisibility() && 'shown' in ${CANVAS}.dataset)`;
	await tab.until(`${there} || (${open}?.checkVisibility() && !${open}.disabled)`);
	if (!(await tab.run<boolean>(there))) await click(tab, open, `'shown' in ${CANVAS}.dataset`);
};
/** What turns and zooms lies behind the round button beside the picture. */
export const openMoves = async (tab: Tab) => {
	await click(tab, `document.querySelector('[data-model] .rest summary')`, `document.querySelector('[data-model] .rest').open`);
};
/** With a real mouse, so what lies over the element takes the press. The drawing starts again; `then` says when it is done. */
export const click = async (tab: Tab, element: string, then = `'still' in ${CANVAS}.dataset`) => {
	const [x, y] = await tab.run<[number, number]>(`((e) => {
		e.scrollIntoView({ block: 'center', behavior: 'instant' });
		delete ${CANVAS}?.dataset.still;
		const { x, y, width, height } = e.getBoundingClientRect();
		return [x + width / 2, y + height / 2];
	})(${element})`);
	for (const type of ['mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
	await tab.until(then);
};

/** The camera of the viewer at the start, calculated here again. */
export const eye = ({ width, height }: Picture, at: readonly [number, number, number], radius: number, start = START) => {
	const camera = new PerspectiveCamera(10, width / height);
	const [turn, lift, half] = [start.turn, start.lift, 5].map((a) => (a * Math.PI) / 180) as [number, number, number];
	const away = radius / Math.sin(Math.atan(0.97 * Math.tan(half) * Math.min(1, camera.aspect)));
	const middle = new Vector3(...at);
	camera.position.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)).multiplyScalar(away).add(middle);
	camera.lookAt(middle);
	camera.updateMatrixWorld();
	return (...point: [number, number, number]) => {
		const { x, y } = new Vector3(...point).project(camera);
		return [((x + 1) / 2) * width, ((1 - y) / 2) * height] as const;
	};
};
