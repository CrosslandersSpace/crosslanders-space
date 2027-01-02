import { Mesh, type Texture } from 'three';
import type { Loaded } from './files.ts';
import { lit } from './light.ts';

/** So long at a time, in milliseconds: between them the page answers. */
const TIME = 20;
/** The graphics do not say how long they took before they are done, so there are never many at once. */
const MOST = 4;

/**
 * Small pictures that are drawn one after another with the stage of the view. `isBusy`: something else is being shown just
 * now. `after`: puts back what the view shows, and ends when the graphics are done.
 */
export function openSamples({ isBusy, after }: { isBusy: () => boolean; after: () => Promise<void> }) {
	let waiting: { signal: AbortSignal; draw: () => boolean; done: (was: boolean) => void }[] = [];
	let running = false;
	const frame = () => new Promise((next) => requestAnimationFrame(next));
	async function run(): Promise<void> {
		running = true;
		while (waiting.length > 0) {
			await frame();
			if (isBusy()) continue;
			const began = performance.now();
			let drawn = 0;
			while (waiting.length > 0 && drawn < MOST && performance.now() - began < TIME) {
				const { signal, draw, done } = waiting.shift()!;
				const was = !signal.aborted && draw();
				if (was) drawn++;
				done(was);
			}
			if (drawn > 0) await after();
		}
		running = false;
	}
	return {
		add: (signal: AbortSignal, draw: () => boolean) =>
			new Promise<boolean>((done) => {
				waiting.push({ signal, draw, done });
				if (!running) void run();
			}),
		/** What waits is for something that is gone. */
		drop(): void {
			for (const { done } of waiting) done(false);
			waiting = [];
		}
	};
}

/** As the view shows it in the sun, not as it is in the file. */
const shownAs = (rgb: [number, number, number]) =>
	`#${lit(rgb.map((c) => c / 255) as [number, number, number]).map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('')}`;
/** Without what is the same in every dye, as a filled gap in a wall is: it tells none of them apart. */
export function tellingOf(colours: string[], all: string[][]): string[] {
	const telling = colours.filter((c, i) => all.some((other) => other[i] !== c));
	return [...new Set(telling.length > 0 ? telling : colours)];
}
/** Of a thing, a colour that covers less than this is not worth a word. */
const LEAST = 0.12;
/** `strips`: colours side by side. A thing shows some of them, each on so much of its surface. */
export function tintsOf({ group, materials }: Loaded, numbers: number[], strips: (readonly [string, Texture])[]): Map<string, string[]> {
	const taken = new Map(numbers.flatMap((n) => { const one = materials.get(n); return one ? [[one.material, one.own?.channel ?? 0] as const] : []; }));
	const wide = (strips[0]?.[1].image as { width: number } | undefined)?.width ?? 0;
	const covered = new Array<number>(wide).fill(0);
	group.traverse((part) => {
		if (!(part instanceof Mesh) || wide === 0) return;
		const { geometry, material } = part as Mesh;
		const channel = Array.isArray(material) ? undefined : taken.get(material as never);
		if (channel === undefined) return;
		const { position } = geometry.attributes;
		const uv = geometry.attributes[channel === 0 ? 'uv' : `uv${channel}`];
		if (!position || !uv) return;
		const count = geometry.index?.count ?? position.count;
		for (let i = 0; i + 2 < count; i += 3) {
			const [a, b, c] = [0, 1, 2].map((n) => geometry.index?.getX(i + n) ?? i + n) as [number, number, number];
			const side = (to: number) => [position.getX(to) - position.getX(a), position.getY(to) - position.getY(a), position.getZ(to) - position.getZ(a)] as const;
			const [[ux, uy, uz], [vx, vy, vz]] = [side(b), side(c)];
			const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3;
			covered[Math.min(wide - 1, Math.floor((u - Math.floor(u)) * wide))]! += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
		}
	});
	const all = covered.reduce((sum, n) => sum + n, 0);
	const columns = covered.map((n, at) => ({ n, at })).filter(({ n }) => n > all * LEAST).sort((a, b) => b.n - a.n).slice(0, 3);
	const paper = Object.assign(document.createElement('canvas'), { width: wide || 1, height: 1 }).getContext('2d', { willReadFrequently: true })!;
	const seen = strips.map(([id, strip]) => {
		paper.clearRect(0, 0, wide, 1);
		paper.drawImage(strip.image as CanvasImageSource, 0, 0);
		const { data } = paper.getImageData(0, 0, wide || 1, 1);
		return [id, columns.map(({ at }) => shownAs([data[at * 4]!, data[at * 4 + 1]!, data[at * 4 + 2]!]))] as const;
	});
	return new Map(seen.map(([id, colours]) => [id, tellingOf(colours, seen.map((s) => s[1]))]));
}
