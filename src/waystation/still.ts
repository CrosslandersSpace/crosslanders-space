import type { PlanId } from '../lib/waystation/garden.ts';
import { FIELD, HOST, SHAPE, standFor, type ViewName, viewOf } from '../lib/waystation/views.ts';
import { buildScene } from './scene.ts';
import { fetchPack } from './world.ts';

const kept: { plan?: PlanId; scene?: Awaited<ReturnType<typeof buildScene>> } = {};
/** Only for tools/waystation: gives out the picture of each view. It is no part of the site. */
Object.assign(window, {
	/** `detail` is null for the scene as it is at first. `pitch`: degrees from which the first view is looked at, for trying. */
	still: async (file: string, detail: string | null, plan: PlanId, name: ViewName, width: number, quality: number, pitch?: number) => {
		if (kept.plan !== plan) {
			kept.scene?.close();
			document.querySelector('canvas')!.replaceWith(document.createElement('canvas'));
			kept.scene = await buildScene(document.querySelector('canvas')!, await fetchPack(file), plan);
			kept.plan = plan;
			if (detail) await kept.scene.complete(await fetchPack(detail));
		}
		const scene = kept.scene!;
		const shape = SHAPE[plan];
		const height = Math.round(width / shape);
		// Drawn twice as large, for clean edges.
		scene.size(width, height, 2);
		const view = viewOf(plan, name);
		const stand = standFor(pitch ? { ...view, from: [0, Math.tan((pitch * Math.PI) / 180), 1] } : view, shape);
		scene.camera.fov = FIELD;
		scene.camera.aspect = shape;
		scene.camera.position.set(...stand);
		scene.camera.lookAt(...view.at);
		scene.camera.clearViewOffset();
		scene.camera.updateMatrixWorld();
		scene.clear(name === 'home' ? null : stand, view.at);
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
