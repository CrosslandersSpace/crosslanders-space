import { Bone, Box3, Group, type Object3D, PerspectiveCamera, Scene, Skeleton, SkinnedMesh, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Point } from '../lib/contracts/assets.ts';
import type { Surface } from '../lib/contracts/systems.ts';
import { besideAt, type Box, type Cells, hang, linesOf, sameView } from '../lib/models/footprint.ts';
import { filesOf } from '../lib/models/outfit.ts';
import { type Dyed, type Look, type Model, type Person, START } from '../lib/models/scene.ts';
import { dress, kept, type Loaded, openFiles } from './files.ts';
import { MOVING, openLight, RESTING } from './light.ts';
import { openMarks } from './marks.ts';

/** `beside`: this figure stands there too, and everything is seen from the same distance. `cells`: they are drawn. */
export type Arrangement = { held: Surface | null; cells: Cells | null; beside: Person | null };

type Body = { root: Group; skeleton: Skeleton };
const FIELD = 30;
const jointOf = ({ name }: Object3D) => (/^j\d+$/.test(name) ? Number(name.slice(1)) : null);

/**
 * Draws a `Look`. It knows nothing of the page around it. Several things stand in one scene, each with its own dyes;
 * what a person wears moves with one skeleton.
 */
export function openStage(canvas: HTMLCanvasElement, find: (id: string) => { models: Model[]; dyes: Record<string, Dyed> }, figure: () => Person | null) {
	// Throws without WebGL.
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
	const scene = new Scene();
	const camera = new PerspectiveCamera(FIELD, 1, 0.01, 200);
	const files = openFiles();
	const poses = new Map<string, Promise<Group>>();
	const bodies = new Map<string, Promise<Body>>();
	const light = openLight(renderer, scene);
	let asked = 0;
	/** The finer drawing that follows when nothing moves any more. */
	let later = 0;
	let frame = 0;
	let now: Look | null = null;
	/** All that has a shadow. */
	const bounds = new Box3();
	/** With the lines of the cells. */
	const inView = new Box3();
	const marks = openMarks();
	let arrangement: Arrangement = { held: null, cells: null, beside: null };
	const boxed = (box: Box3): Box => [box.min.toArray() as Point, box.max.toArray() as Point];

	const pose = (path: string) => kept(poses, path, async () => (await new GLTFLoader().loadAsync(path)).scene);
	/** The joints of the file at rest, as all clothing expects them. */
	const body = (path: string) =>
		kept(bodies, path, async () => {
			const root = new Group();
			const bones: Bone[] = [];
			// Parents come before their children.
			(await pose(path)).traverse((node) => {
				const joint = jointOf(node);
				if (joint === null) return;
				const bone = new Bone();
				bone.position.copy(node.position);
				bone.quaternion.copy(node.quaternion);
				bones[joint] = bone;
				(bones[jointOf(node.parent!) ?? -1] ?? root).add(bone);
			});
			root.updateMatrixWorld(true);
			return { root, skeleton: new Skeleton(bones) };
		});
	function draw(): void {
		const { clientWidth: width, clientHeight: height } = canvas;
		if (!now || width === 0 || height === 0) return;
		// The lines need it on every screen.
		renderer.setPixelRatio(2);
		renderer.setSize(width, height, false);
		camera.aspect = width / height;
		const same = arrangement.beside && sameView(boxed(inView));
		const middle = same ? new Vector3(...same.middle) : inView.getCenter(new Vector3());
		const radius = same ? same.radius : Math.max(inView.getSize(new Vector3()).length() / 2, 0.05);
		const half = (FIELD * Math.PI) / 360;
		const away = radius / Math.sin(Math.atan(Math.tan(half) * Math.min(1, camera.aspect))) / now.near;
		const turn = (now.turn * Math.PI) / 180;
		const lift = (now.lift * Math.PI) / 180;
		camera.position.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)).multiplyScalar(away).add(middle);
		camera.near = Math.max(away - radius * 2, away / 100);
		camera.far = away + radius * 2;
		camera.lookAt(middle);
		camera.updateProjectionMatrix();
		const floorAt = now.person || arrangement.beside ? 0 : bounds.min.y;
		/** About a point of the screen, wherever it is seen from. */
		const wide = (away / height) * 0.9;
		light.draw(camera, bounds, floorAt, MOVING);
		marks.draw(renderer, camera, wide);
		delete canvas.dataset.still;
		clearTimeout(later);
		cancelAnimationFrame(frame);
		later = window.setTimeout(() => {
			const steps = light.steps(camera, bounds, floorAt, RESTING);
			const next = () => {
				if (!steps.next().done) frame = requestAnimationFrame(next);
				else {
					marks.draw(renderer, camera, wide);
					canvas.dataset.still = '';
				}
			};
			next();
		}, 120);
	}
	const sized = new ResizeObserver(() => draw());
	sized.observe(canvas);

	/** Puts a figure in its pose and says the box around all that it wears, a high hat too. */
	const stand = ({ root, skeleton }: Body, how: Group | null, clothes: Loaded[], [x, z]: [x: number, z: number]) => {
		scene.add(root);
		root.position.set(x, 0, z);
		how?.traverse((node) => {
			const bone = skeleton.bones[jointOf(node) ?? -1];
			bone?.position.copy(node.position);
			bone?.quaternion.copy(node.quaternion);
		});
		root.updateMatrixWorld(true);
		const around = new Box3();
		for (const { group } of clothes) {
			group.updateMatrixWorld(true);
			group.traverse((part) => {
				if (!(part instanceof SkinnedMesh)) return;
				// The file says only where it is at rest.
				part.computeBoundingBox();
				around.union(part.boundingBox!);
			});
		}
		return around;
	};

	return {
		/** For the next `show`. */
		arrange(to: Arrangement): void {
			arrangement = to;
		},
		/** Only the last one asked for is shown. */
		async show(look: Look): Promise<void> {
			const mine = ++asked;
			const person = look.person ? figure() : null;
			const posed = person?.poses.find((p) => p.id === look.person!.pose);
			const [who, stands] = await Promise.all([person ? body(person.rest) : null, posed ? pose(posed.path) : null]);
			const all = await Promise.all(
				filesOf(look, find, person).map(async ({ file, colours: pictures }) => {
					const [thing, colours] = await Promise.all([
						files.load(file.path, who?.skeleton ?? null),
						Promise.all([...pictures].map(async ([material, one]) => ({ material, map: one ? await files.picture(one) : null, pattern: one?.pattern })))
					]);
					return { file, thing, colours };
				})
			);
			const { held, cells, beside } = arrangement;
			const guest = beside && (await body(beside.rest));
			const [stood, clothes] = guest
				? await Promise.all([pose(beside.poses[0]!.path), Promise.all(filesOf({ ...look, things: [] }, find, beside).map(({ file }) => files.load(file.path, guest.skeleton)))])
				: [null, []];
			if (mine !== asked) return;
			for (const part of [...scene.children]) if (part instanceof Group) scene.remove(part);
			bounds.makeEmpty();
			if (who) bounds.copy(stand(who, stands, all.map((a) => a.thing), [0, 0]));
			const tone = person?.skins.find((s) => s.id === look.person!.skin)?.rgb;
			for (const { file, thing, colours } of all) {
				const skin = thing.materials.get(file.skin ?? -1);
				if (skin && tone) skin.material.color.setRGB(...tone);
				else skin?.material.color.copy(skin.colour);
				for (const { material, map, pattern } of colours) {
					const found = thing.materials.get(material);
					if (found) dress(found, map, pattern === true);
				}
				scene.add(thing.group);
				if (who) continue;
				thing.group.position.y = 0;
				bounds.expandByObject(thing.group);
			}
			const lines = cells ? linesOf(held, cells) : [];
			const drawn = new Box3().setFromPoints(lines.flat().map((p) => new Vector3(...p)));
			const up = beside ? hang(held, Math.min(bounds.min.y, drawn.min.y)) : 0;
			if (!who) for (const { thing } of all) thing.group.position.y = up;
			bounds.translate(new Vector3(0, up, 0));
			marks.set(lines, up);
			inView.copy(bounds);
			if (lines.length > 0) inView.union(drawn.translate(new Vector3(0, up, 0)));
			if (guest) {
				for (const { group } of clothes) scene.add(group);
				const around = stand(guest, stood, clothes, besideAt(boxed(inView), START.turn));
				bounds.union(around);
				inView.union(around);
			}
			now = look;
			draw();
		},
		/** The same things from another side: at once, without waiting for anything. */
		turnTo(look: Look): void {
			now = look;
			draw();
		},
		async close(): Promise<void> {
			asked++;
			sized.disconnect();
			clearTimeout(later);
			cancelAnimationFrame(frame);
			light.close();
			marks.close();
			await files.close();
			for (const one of await Promise.allSettled(bodies.values())) if (one.status === 'fulfilled') one.value.skeleton.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
