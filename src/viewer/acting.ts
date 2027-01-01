import { type AnimationClip, type Group, type Interpolant, type KeyframeTrack, type Skeleton, SRGBColorSpace, type Texture, TextureLoader } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BEATS, type Acting, beatAt, type Beat, cellAt, type Face, type FaceStep, type Lengths } from '../lib/models/acting.ts';
import { kept, type Loaded, openFiles } from './files.ts';
import type { Turner } from './turning.ts';

type Part = keyof Omit<Face, 'model' | 'brows'> | 'browLeft' | 'browRight';
/** What one figure does in one part of the movement. */
type Clip = { moves: { joint: number; what: 'position' | 'quaternion' | 'scale'; by: Interpolant }[]; faces: Partial<Record<Part, FaceStep[]>> };
export type Movement = { lengths: Lengths; roles: Partial<Record<Beat, Clip>>[] };

/** Reads `0.enter`, `1.loop` … */
function movementOf(clips: AnimationClip[], roles: number): Movement {
	const found: Movement = { lengths: {}, roles: Array.from({ length: roles }, () => ({})) };
	for (const clip of clips) {
		const [role, beat] = clip.name.split('.') as [string, Beat];
		const into = found.roles[Number(role)];
		if (!into || !BEATS.includes(beat)) continue;
		const { seconds, face = {} } = clip.userData as { seconds?: number; face?: Clip['faces'] };
		found.lengths[beat] = Math.max(found.lengths[beat] ?? 0, seconds ?? clip.duration);
		into[beat] = {
			faces: face,
			moves: clip.tracks.flatMap((track) => {
				const [, joint, what] = /^j(\d+)\.(position|quaternion|scale)$/.exec(track.name) ?? [];
				return joint === undefined ? [] : [{ joint: Number(joint), what: what as 'position', by: (track as KeyframeTrack & { createInterpolant(): Interpolant }).createInterpolant() }];
			})
		};
	}
	return found;
}

/** A figure with everything that it wears: nothing of it is shared with another one. */
export type Actor = { root: Group; skeleton: Skeleton; /** With the path of its file. */ worn: { path: string; thing: Loaded }[] };

/** What figures need that move: a set of files for each, because two in the same clothes have two faces and stand in two places. */
export function openActing() {
	const wardrobes: ReturnType<typeof openFiles>[] = [];
	const movements = new Map<string, Promise<Movement>>();
	const sheets = new Map<string, Promise<Texture>>();
	/** The sheets as they lie on the faces, for as long as these are shown. */
	let laid: Texture[] = [];
	const clear = () => {
		for (const one of laid) one.dispose();
		laid = [];
	};
	const sheet = (path: string) => kept(sheets, path, async () => Object.assign(await new TextureLoader().loadAsync(path), { flipY: false, colorSpace: SRGBColorSpace }));

	return {
		files: (role: number) => (wardrobes[role] ??= openFiles()),
		/** Only the last one is kept. */
		async read({ path, roles }: Acting): Promise<Movement> {
			for (const other of movements.keys()) if (other !== path) movements.delete(other);
			return kept(movements, path, async () => movementOf((await new GLTFLoader().loadAsync(path)).animations, roles.length));
		},
		/** Lays the faces on and says how all of them stand at a time. `isWanted`: somebody still waits for this. */
		async cast(movement: Movement, actors: Actor[], face: Face | null, isWanted: () => boolean): Promise<Turner | null> {
			const paths = face ? { eyes: face.eyes.path, mouth: face.mouth.path, browLeft: face.brows.left, browRight: face.brows.right } : null;
			const pictures = paths && Object.fromEntries(await Promise.all(Object.entries(paths).map(async ([part, at]) => [part, await sheet(at)] as const)));
			if (!isWanted()) return null;
			clear();
			const cells = actors.map(({ worn }) => {
				const own = new Map<Part, Texture>();
				const lay = (part: Part, path: string, number: number) => {
					const on = worn.find((w) => w.path === path)?.thing.materials.get(number);
					if (!on) return;
					const map = pictures![part]!.clone();
					map.repeat.set(0.25, 0.25);
					map.channel = on.own?.channel ?? 0;
					// The sheet has the colours itself.
					on.material.color.set(0xffffff);
					on.material.map = map;
					on.material.needsUpdate = true;
					own.set(part, map);
					laid.push(map);
				};
				if (face) {
					lay('eyes', face.model, face.eyes.material);
					lay('mouth', face.model, face.mouth.material);
					lay('browLeft', face.brows.path, 0);
					lay('browRight', face.brows.path, 1);
				}
				return own;
			});
			const rests = actors.map(({ skeleton }) => skeleton.bones.map((bone) => ({ bone, position: bone.position.clone(), quaternion: bone.quaternion.clone() })));
			let last: Beat | null = null;
			return {
				turnTo(seconds) {
					const { beat, at } = beatAt(seconds, movement.lengths);
					for (const [role, { skeleton }] of actors.entries()) {
						const clip = movement.roles[role]?.[beat];
						if (!clip) continue;
						// What a part does not move is at rest in it.
						if (beat !== last)
							for (const { bone, position, quaternion } of rests[role]!) {
								bone.position.copy(position);
								bone.quaternion.copy(quaternion);
								bone.scale.set(1, 1, 1);
							}
						for (const { joint, what, by } of clip.moves) skeleton.bones[joint]?.[what].fromArray(by.evaluate(at) as unknown as number[]);
						for (const [part, map] of cells[role]!) {
							const [column, row] = cellAt(clip.faces[part], at);
							map.offset.set(column / 4, row / 4);
						}
					}
					last = beat;
				}
			};
		},
		async close(): Promise<void> {
			clear();
			for (const one of await Promise.allSettled(sheets.values())) if (one.status === 'fulfilled') one.value.dispose();
			await Promise.all(wardrobes.map((files) => files.keep(new Set())));
		}
	};
}
