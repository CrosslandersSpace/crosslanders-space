import { FIELD, SHAPE, standFor, VIEWS } from '../lib/waystation/views.ts';
import { SET_IDS } from '../lib/waystation/sets.ts';
import { unpack } from '../lib/waystation/pack.ts';
import { buildScene } from './scene.ts';
import { showFor } from './world.ts';

/** Only for tools/waystation: gives out the picture of each view. It is no part of the site. */
Object.assign(window, {
	still: async (file: string, name: keyof typeof VIEWS, width: number, quality: number, from?: [number, number, number], to?: [number, number, number]) => {
		const kept = window as unknown as { scene?: Awaited<ReturnType<typeof buildScene>> };
		if (!kept.scene) {
			const answer = await fetch(file);
			const plain = answer.body!.pipeThrough(new DecompressionStream('gzip'));
			kept.scene = await buildScene(document.querySelector('canvas')!, unpack(new Uint8Array(await new Response(plain).arrayBuffer())));
		}
		const { scene } = kept;
		const height = Math.round(width / SHAPE);
		// Drawn twice as large, for clean edges.
		scene.size(width, height, 2);
		showFor(scene, name);
		for (const id of SET_IDS) for (const thing of scene.sets[id]) thing.visible = id === SET_IDS[0];
		scene.drift(0);
		scene.camera.fov = FIELD;
		scene.camera.aspect = SHAPE;
		scene.camera.position.set(...(from ?? standFor(VIEWS[name])));
		scene.camera.lookAt(...(to ?? VIEWS[name].at));
		scene.camera.clearViewOffset();
		scene.draw();
		const small = new OffscreenCanvas(width, height);
		const context = small.getContext('2d')!;
		context.imageSmoothingQuality = 'high';
		context.drawImage(document.querySelector('canvas')!, 0, 0, width, height);
		const bytes = new Uint8Array(await (await small.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
		return { height, base64: btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')) };
	}
});
