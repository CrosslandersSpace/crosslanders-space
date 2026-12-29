import type { PlanId } from '../lib/waystation/garden.ts';
import { isHosted } from '../lib/waystation/places.ts';
import { FIELD, HOST, SHAPE, standFor, type ViewName, viewOf } from '../lib/waystation/views.ts';
import { buildScene } from './scene.ts';
import { fetchPack } from './fetch.ts';

const kept: { plan?: PlanId; scene?: Awaited<ReturnType<typeof buildScene>> } = {};
/** Only for tools/waystation: gives out the picture of each view. It is no part of the site. */
Object.assign(window, {
	/** `across`, `down`: so much larger than the view the picture is. `detail` is null for the scene as it is at first. `pitch`: degrees from which the first view is looked at, for trying. */
	still: async (file: string, detail: string | null, plan: PlanId, name: ViewName, width: number, quality: number, across: number, down: number, pitch?: number) => {
		if (kept.plan !== plan) {
			kept.scene?.close();
			document.querySelector('canvas')!.replaceWith(document.createElement('canvas'));
			kept.scene = await buildScene(document.querySelector('canvas')!, await fetchPack(file), plan);
			kept.plan = plan;
			if (detail) await kept.scene.complete(await fetchPack(detail));
		}
		const scene = kept.scene!;
		const shape = SHAPE[plan];
		const height = Math.round((width / across / shape) * down);
		// Drawn twice as large, for clean edges.
		scene.size(width, height, 2, 2);
		const view = viewOf(plan, name);
		const stand = standFor(pitch ? { ...view, from: [0, Math.tan((pitch * Math.PI) / 180), 1] } : view, shape);
		scene.camera.fov = FIELD;
		scene.camera.aspect = shape;
		scene.camera.position.set(...stand);
		scene.camera.lookAt(...view.at);
		const [wide, high] = [width / across, height / down];
		scene.camera.setViewOffset(wide, high, (wide - width) / 2, (high - height) / 2, width, height);
		scene.camera.updateMatrixWorld();
		scene.clear(name === 'home' ? null : stand, view.at);
		scene.drift(0);
		scene.meet(isHosted(name) ? HOST[name] : null, true);
		const things = scene.draw();
		const small = new OffscreenCanvas(width, height);
		const context = small.getContext('2d')!;
		context.imageSmoothingQuality = 'high';
		context.drawImage(document.querySelector('canvas')!, 0, 0, width, height);
		const bytes = new Uint8Array(await (await small.convertToBlob({ type: 'image/webp', quality })).arrayBuffer());
		return { height, things, missed: isHosted(name) ? scene.missedBy(HOST[name]) : null, base64: btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join('')) };
	}
});
