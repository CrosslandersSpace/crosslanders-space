import { FIELD, SHAPE, standFor, type Point, VIEWS } from '../lib/waystation/views.ts';
import { buildScene } from './scene.ts';
import { fetchPack, HOST } from './world.ts';

/** Only for tools/waystation: gives out the picture of each view. It is no part of the site. */
Object.assign(window, {
	/** `detail` is null for the scene as it is at first. */
	still: async (file: string, detail: string | null, name: keyof typeof VIEWS, width: number, quality: number, from?: Point, to?: Point) => {
		const kept = window as unknown as { scene?: Awaited<ReturnType<typeof buildScene>> };
		if (!kept.scene) {
			kept.scene = await buildScene(document.querySelector('canvas')!, await fetchPack(file));
			if (detail) await kept.scene.complete(await fetchPack(detail));
		}
		const { scene } = kept;
		const height = Math.round(width / SHAPE);
		// Drawn twice as large, for clean edges.
		scene.size(width, height, 2);
		const [stand, at] = [from ?? standFor(VIEWS[name]), to ?? VIEWS[name].at];
		scene.camera.fov = FIELD;
		scene.camera.aspect = SHAPE;
		scene.camera.position.set(...stand);
		scene.camera.lookAt(...at);
		scene.camera.clearViewOffset();
		scene.camera.updateMatrixWorld();
		scene.clear(name === 'home' ? null : stand, at);
		scene.drift(0);
		scene.meet(name === 'home' ? null : HOST[name], true);
		const things = scene.draw();
		const small = new OffscreenCanvas(width, height);
		const context = small.getContext('2d')!;
		context.imageSmoothingQuality = 'high';
		context.drawImage(document.querySelector('canvas')!, 0, 0, width, height);
		const bytes = new Uint8Array(await (await small.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
		return { height, things, missed: name === 'home' ? null : scene.missedBy(HOST[name]), base64: btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')) };
	}
});
