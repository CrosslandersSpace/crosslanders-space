/** The picture of the viewer as it stands on the screen, and where its camera sees a point. */
import { PerspectiveCamera, Vector3 } from 'three';
import { START } from '../../src/lib/models/scene.ts';
import type { Tab } from './browser.ts';

/** What lies over the picture is no part of it. */
const SIGNS = `document.querySelector('[data-model] .steps')`;
const CANVAS = `document.querySelector('[data-model] canvas')`;
export type Picture = { width: number; height: number; points: Uint8Array };
export const look = async (tab: Tab): Promise<Picture> => {
	await tab.until(`'still' in ${CANVAS}.dataset`);
	const clip = await tab.run<object>(`(${CANVAS}.scrollIntoView(), (({ x, y, width, height }) => ({ x: x + scrollX, y: y + scrollY, width: Math.floor(width), height: Math.floor(height), scale: 1 }))(${CANVAS}.getBoundingClientRect()))`);
	await tab.run(`void ${SIGNS}.style.setProperty('visibility', 'hidden')`);
	await tab.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))');
	const { data } = await tab.send('Page.captureScreenshot', { format: 'png', clip });
	await tab.run(`void ${SIGNS}.style.removeProperty('visibility')`);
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
export const rgb = ({ width, points }: Picture, x: number, y: number) => [...points.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)] as [number, number, number];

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
export const eye = ({ width, height }: Picture, at: readonly [number, number, number], radius: number) => {
	const camera = new PerspectiveCamera(30, width / height);
	const [turn, lift, half] = [START.turn, START.lift, 15].map((a) => (a * Math.PI) / 180) as [number, number, number];
	const away = radius / Math.sin(Math.atan(Math.tan(half) * Math.min(1, camera.aspect)));
	const middle = new Vector3(...at);
	camera.position.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)).multiplyScalar(away).add(middle);
	camera.lookAt(middle);
	camera.updateMatrixWorld();
	return (...point: [number, number, number]) => {
		const { x, y } = new Vector3(...point).project(camera);
		return [((x + 1) / 2) * width, ((1 - y) / 2) * height] as const;
	};
};
