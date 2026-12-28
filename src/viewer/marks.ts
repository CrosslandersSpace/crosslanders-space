import { BoxGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, type PerspectiveCamera, Quaternion, Scene, Vector3, type WebGLRenderer } from 'three';
import type { Box } from '../lib/models/footprint.ts';

const COLOUR = 0x17598f;

/** Thin lines among the things: clear where they are in front, and faint through what hides them. They have no light and no shadow. */
export function openMarks(colour = COLOUR) {
	const scene = new Scene();
	const bar = new BoxGeometry(1, 1, 1);
	const materials = [
		new MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.28, depthTest: false, depthWrite: false }),
		new MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.9, depthWrite: false })
	];
	let lines: Box[] = [];
	let meshes: InstancedMesh[] = [];
	const clear = () => {
		for (const old of meshes) {
			scene.remove(old);
			old.dispose();
		}
		meshes = [];
	};
	return {
		set(to: Box[], up: number): void {
			lines = to.map(([a, b]) => [[a[0], a[1] + up, a[2]], [b[0], b[1] + up, b[2]]]);
			clear();
			if (lines.length === 0) return;
			meshes = materials.map((material) => Object.assign(new InstancedMesh(bar, material, lines.length), { frustumCulled: false }));
			scene.add(...meshes);
		},
		/** Over what the camera has just seen, whose depths are still there. `wide`: of a line, in metres. */
		draw(renderer: WebGLRenderer, camera: PerspectiveCamera, wide: number): void {
			if (lines.length === 0) return;
			const place = new Matrix4();
			for (const [i, [from, to]] of lines.entries()) {
				const [a, b] = [new Vector3(...from), new Vector3(...to)];
				place.compose(a.clone().add(b).divideScalar(2), new Quaternion(), b.sub(a).addScalar(wide));
				for (const mesh of meshes) mesh.setMatrixAt(i, place);
			}
			for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
			const own = renderer.autoClear;
			renderer.autoClear = false;
			renderer.render(scene, camera);
			renderer.autoClear = own;
		},
		close(): void {
			clear();
			bar.dispose();
			for (const material of materials) material.dispose();
		}
	};
}
