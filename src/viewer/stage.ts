import { Bone, Box3, Color, Group, Mesh, MeshStandardMaterial, type Object3D, PerspectiveCamera, PlaneGeometry, Scene, Skeleton, SkinnedMesh, type Texture, TextureLoader, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { DyePlace, Point } from '../lib/contracts/assets.ts';
import type { Surface } from '../lib/contracts/systems.ts';
import type { Acting, Face as ChangingFace } from '../lib/models/acting.ts';
import { backOf, besideAt, type Box, type Cells, hang, isFlat, linesOf, sameView } from '../lib/models/footprint.ts';
import { awayAround, awayAt, awayBetween, awayFrom, frameOf, middleAt, nearIn, partOf, type Shift, shifted } from '../lib/models/closer.ts';
import { type Colouring, filesOf, type Shining } from '../lib/models/outfit.ts';
import { type Dyed, type Look, type Model, type ModelFile, otherSide, type Person, type Shown, START, turned } from '../lib/models/scene.ts';
import { dyedSide, type Face } from '../lib/models/side.ts';
import { openSamples, tintsOf } from './samples.ts';
import { dress, kept, type Loaded, openFiles } from './files.ts';
import type { openActing as OpenActing } from './acting.ts';
import type { openFlames as OpenFlames } from './flames.ts';
import type { openParticles as OpenParticles, Times } from './particles.ts';
import { type Burning, isStirring, MOVING, openLight, type Placed, type Quality, RESTING, SETTLED, SUN, wavingAt } from './light.ts';
import { openMarks } from './marks.ts';
import type { Turner } from './turning.ts';

/** `beside`: this figure stands there too, and everything is seen from the same distance. `cells`: they are drawn. `below`: it is on a ceiling. */
export type Arrangement = { held: Surface | null; cells: Cells | null; beside: Person | null; /** The skin of that figure. */ tone: string | null; below: boolean };
/** `dark`: without the sun. `on`: its lamp, if it has one. `calm`: nothing moves by itself. `moving`: what can go round does. */
export type Room = { dark: boolean; on: boolean; calm: boolean; moving: boolean };
/** Between two pictures of a flame, in milliseconds. */
const FLICKER = 80;
/** And of what goes round. */
const TURNS = 33;
/** The mirror is small and drawn in one go, so fewer directions of light do. */
const MIRROR: Quality = { ...RESTING, sun: 4 };

/** Ends when the graphics have done all that they were told. The page goes on meanwhile. */
async function drawnAll(gl: WebGL2RenderingContext): Promise<void> {
	const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
	gl.flush();
	while (done && gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED) await new Promise((next) => setTimeout(next, 4));
	gl.deleteSync(done);
}

/** What a look is made of. */
export type Source = { find: (id: string) => { models: Model[]; dyes: Record<string, Dyed> }; person: Person | null; flames?: Shown['flames']; effects?: Shown['effects']; seasons?: Shown['seasons']; /** So far the first view is turned, if it is not the usual one. */ turn?: number;
	/** The first view is near to the first thing, as with a dye on its sample or with what is worn: that is what one wants to see. The whole figure is one step out. */ closer?: boolean;
	/** The figure is what one wants to see, so it is as large as the place lets it be. */
	filled?: boolean;
	/** The figures move, and nothing else is shown. `reader`: which of them has the look of the reader; the others have the skin of `other`. */ acting?: Acting & { face: ChangingFace | null; reader: number; other: string | null } };
/** Between the keys of a second and its numbers, evenly. */
function keyed(keys: [second: number, value: number[]][], seconds: number): number[] {
	const after = keys.findIndex(([s]) => s > seconds);
	if (after <= 0) return keys.at(after === 0 ? 0 : -1)![1];
	const [[from, a], [to, b]] = [keys[after - 1]!, keys[after]!];
	return a.map((n, i) => n + ((b[i]! - n) * (seconds - from)) / (to - from));
}
/** Where the sun of the usual first view stands. */
const HOME = SUN.clone();

/** The faces of a file that is not worn, and whether they take a dye. */
function facesOf({ group, materials }: Loaded, { places, pattern }: ModelFile): { face: Face; dyed: boolean }[] {
	const takes = new Set([...places.map((p) => p.material), ...pattern].map((n) => materials.get(n)?.material));
	group.updateMatrixWorld(true);
	const faces: { face: Face; dyed: boolean }[] = [];
	group.traverse((part) => {
		if (!(part instanceof Mesh)) return;
		const { geometry, material, matrixWorld } = part as Mesh;
		const { position } = geometry.attributes;
		const count = geometry.index?.count ?? position!.count;
		const corner = (i: number) => new Vector3().fromBufferAttribute(position!, geometry.index?.getX(i) ?? i).applyMatrix4(matrixWorld).toArray() as Point;
		for (let i = 0; i + 2 < count; i += 3) faces.push({ face: [corner(i), corner(i + 1), corner(i + 2)], dyed: takes.has(material as MeshStandardMaterial) });
	});
	return faces;
}

/** All corners of a thing as it stands now. Of something that is worn only what has the dye, because the skin comes with it. */
function pointsOf({ thing: { group, materials }, colours, file }: { thing: Loaded; colours: { material: number; map: unknown }[]; file: ModelFile }): Point[] {
	const dyed = new Set(colours.flatMap(({ material, map }) => (map ? [materials.get(material)?.material] : [])));
	const skin = materials.get(file.skin ?? -1)?.material;
	const points: Point[] = [];
	group.updateMatrixWorld(true);
	group.traverse((part) => {
		if (!(part instanceof Mesh)) return;
		const material = (part as Mesh).material as MeshStandardMaterial;
		if (part instanceof SkinnedMesh && (dyed.size > 0 ? !dyed.has(material) : material === skin)) return;
		const at = new Vector3();
		for (let i = 0; i < part.geometry.attributes.position!.count; i++) points.push(part.getVertexPosition(i, at).applyMatrix4(part.matrixWorld).toArray() as Point);
	});
	return points;
}

/** Of a movement: looked at so many times, at some corners of each part. */
const MOMENTS = 40;
/** What is measured so needs less room at the edge. */
const ROOM = 1.1;
function* someOf(part: SkinnedMesh): Generator<Point> {
	const { count } = part.geometry.attributes.position!;
	const at = new Vector3();
	for (let i = 0; i < count; i += Math.max(1, Math.floor(count / 60))) yield part.getVertexPosition(i, at).applyMatrix4(part.matrixWorld).toArray() as Point;
}

/** One file of what is shown, with the colours that it has on. */
export type Part = { file: ModelFile; thing: Loaded; colours: { material: number; map: Texture | null; pattern: boolean }[]; shining: Map<number, Shining> };

type Flames = ReturnType<typeof OpenFlames>;
type Particles = ReturnType<typeof OpenParticles>;
type Body = { root: Group; skeleton: Skeleton };
/** How much is seen, up and down, in degrees. A thing is seen as in its picture: from far away, and only that much. Figures that move or try something on are seen as somebody who stands nearer. */
const FIELD = { thing: 10, figure: 30 };
const tallOf = (degrees: number) => Math.tan((degrees * Math.PI) / 360);
const jointOf = ({ name }: Object3D) => (/^j\d+$/.test(name) ? Number(name.slice(1)) : null);

/**
 * Draws a `Look`. It knows nothing of the page around it. Several things stand in one scene, each with its own dyes;
 * what a person wears moves with one skeleton.
 */
export function openStage(canvas: HTMLCanvasElement) {
	// Throws without WebGL.
	const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
	const scene = new Scene();
	const camera = new PerspectiveCamera(FIELD.thing, 1, 0.01, 200);
	/** Half of what is seen up and down, at a distance of 1. */
	let tall = 0;
	const lens = (degrees: number) => {
		camera.fov = degrees;
		tall = tallOf(degrees);
	};
	lens(FIELD.thing);
	/** Where the colours of the seasons are. The same for all things of the site. */
	let seasons: string | null = null;
	const files = openFiles(() => seasons);
	const poses = new Map<string, Promise<Group>>();
	const bodies = new Map<string, Promise<Body>>();
	/** Pictures of flames. */
	const sheets = new Map<string, Promise<Texture>>();
	const light = openLight(renderer, scene);
	const sheet = (path: string) => kept(sheets, path, async () => Object.assign(await new TextureLoader().loadAsync(path), { flipY: false }));
	// Few things need these, so they are loaded with the first one that does.
	let flames: Flames | null = null;
	let particles: Particles | null = null;
	let gestures: ReturnType<typeof OpenActing> | null = null;
	async function setFlames(...how: Parameters<Flames['set']>): Promise<void> {
		if (how[0].length > 0) {
			const { openFlames } = await import('./flames.ts');
			flames ??= openFlames(sheet);
		}
		await flames?.set(...how);
	}
	async function setParticles(...how: Parameters<Particles['set']>): Promise<void> {
		if (how[0].length > 0) {
			const { openParticles } = await import('./particles.ts');
			particles ??= openParticles(sheet);
		}
		await particles?.set(...how);
	}
	/** What is drawn over these things: their own sheets, and with `all` the fire, the smoke and the rest. */
	function over(parts: Part[], all: boolean): Burning | null {
		const those: Burning[] = parts.flatMap(({ thing }) => thing.sheets ?? []);
		if (all && particles?.any()) those.push(particles);
		return those.length === 0 ? null : { fades: those.at(-1)!.fades, draw: (...how) => those.forEach((one) => one.draw(...how)) };
	}
	/** When the lamp was last switched while something was shown, and since when the thing is shown. What is shown first burns already. */
	let switched: number | null = null;
	let began = 0;
	/** Drawing was too slow: what burns has stood still since then. */
	let stopped: number | null = null;
	/** Where what burns is now, and whether it goes on. */
	function burnt(): { times: Times; goesOn: boolean; since: number | null } {
		// The clock is asked only where something needs it.
		if ((particles?.none() ?? true) && !lamp?.of.placed?.some(({ on }) => on)) return { times: { always: null, on: null, off: null }, goesOn: false, since: null };
		const clock = performance.now();
		const gone = (from: number) => (clock - from) / 1000;
		const since = room.calm || switched === null ? null : gone(switched);
		const settled = room.calm ? Math.max(stopped ?? SETTLED, 2) : SETTLED + gone(began);
		const off = since !== null && !room.on && since < (particles?.goesOut() ?? 0) ? since : null;
		const times: Times = { always: settled, on: room.on ? (since ?? settled) : null, off };
		const arrives = since !== null && room.on && lamp?.of.placed?.some(({ on }) => on && since < Math.max(...on.strength.map(([s]) => s), ...on.colour.map(([s]) => s)));
		return { times, since: room.on ? since : null, goesOn: !room.calm && (particles?.has('always') || (room.on && particles?.has('on')) || off !== null || arrives === true) };
	}
	let room: Room = { dark: false, on: false, calm: true, moving: false };
	/** Of the thing that is shown. `gone`: seconds that they have gone round, `last`: when that was. */
	const turners = new WeakMap<Loaded, Turner>();
	let going: Turner[] = [];
	let gone = 0;
	let last = 0;
	/** Something of what is shown moves by itself, as in the wind. `blown`: seconds of that, `tired`: drawing is too slow for it. */
	let stirring = false;
	let blown = 0;
	let tired = false;
	/** How much of the lamp there is, on its way to on or off. */
	let lit = 0;
	/** The first thing with a lamp, and how high it hangs. */
	let lamp: { of: NonNullable<ModelFile['lamp']>; up: number } | null = null;
	let asked = 0;
	/** The finer drawing that follows when nothing moves any more. */
	let later = 0;
	let frame = 0;
	let now: Look | null = null;
	/** Of what is shown. */
	let made: Source | null = null;
	/** All that has a shadow. */
	const bounds = new Box3();
	/** With the lines of the cells. */
	const inView = new Box3();
	/** Of the first thing alone, without the figure: its arms belong to a shirt too. */
	const piece = new Box3();
	/** The `near` with which the piece fills the picture. */
	let nearest = 1;
	/** Where the reader has moved the picture to. */
	let shift: Shift = { x: 0, y: 0 };
	/** What is shown of a body, if that is known. */
	let part: ReturnType<typeof partOf> = null;
	/** A movement reaches farther to some sides: how far away it has to be seen from each. */
	let sides: number[] | null = null;
	/** The same in the pose of now, seen from the side of the first view: `of` is that pose. */
	let fitted = { near: 1, of: '', turn: 0, lift: 0 };
	/** The lights that the thing itself has, so many seconds after they were switched on. null: long ago. */
	const placedAt = (since: number | null): Placed[] =>
		(lamp?.of.placed ?? []).map(({ at, colour, strength, radius, spot, on }) => {
			const [much, tint] = since === null || !on ? [strength, colour] : [keyed(on.strength.map(([s, v]) => [s, [v]]), since)[0]!, keyed(on.colour, since) as Point];
			return { at: new Vector3(...at).setY(at[1] + lamp!.up), colour: new Color(...tint).multiplyScalar(much), radius, ...(spot && { along: { to: new Vector3(...spot.direction), inner: spot.inner, outer: spot.outer } }) };
		});
	const marks = openMarks();
	/** Shows the other side of a person. `reflected`: what it shows, null if that is out of date. */
	let mirror: HTMLCanvasElement | null = null;
	let reflected: number | null = null;
	/** A plain piece of wall or ceiling. It is seen only from the side of the thing, so that it never hides it. */
	const back = new Group().add(new Mesh(new PlaneGeometry(1, 1), new MeshStandardMaterial({ color: 0xc2bdb5, metalness: 0 })));
	let arrangement: Arrangement = { held: null, cells: null, beside: null, tone: null, below: false };
	/** What stands in the scene, and what stands there only to compare it with or to hold it. */
	let worn: Part[] = [];
	let wearer: Body | null = null;
	let others: Object3D[] = [];
	/** All of it, without the figure beside it. */
	const alone = new Box3();
	/** So many looks are on their way. */
	let coming = 0;
	const boxed = (box: Box3): Box => [box.min.toArray() as Point, box.max.toArray() as Point];

	const pose = (path: string) => kept(poses, path, async () => (await new GLTFLoader().loadAsync(path)).scene);
	/** The joints of the file at rest, as all clothing expects them. */
	const body = (path: string, which = 0) =>
		kept(bodies, `${which} ${path}`, async () => {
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
	const coloursOf = (pictures: Map<number, Colouring | null>) =>
		Promise.all([...pictures].map(async ([material, one]) => ({ material, map: one ? await files.picture(one) : null, pattern: one?.pattern === true })));
	function colour(parts: Part[]): void {
		for (const { file, thing, colours, shining } of parts) {
			for (const { material, map, pattern } of colours) {
				const found = thing.materials.get(material);
				if (found) dress(found, map, pattern);
			}
			for (const [number, { material }] of thing.materials) {
				light.glow(material, file.lamp?.glow.filter((g) => g.material === number) ?? []);
				light.shine(material, shining.get(number) ?? null);
			}
		}
	}
	/** The light goes with the one who looks, so that no shadow falls towards them. Of a flat thing on a ceiling the side that is seen has it. The sun belongs to all drawings, so each one sets it. */
	function setSun(): void {
		const low = arrangement.below && !arrangement.beside && now !== null && now.lift < 0 && isFlat(boxed(bounds));
		SUN.copy(HOME);
		if (low) SUN.y *= -1;
	}
	let fills = false;
	/** From where all is seen that is there, before anybody goes nearer. */
	function whole(aspect: number): { middle: Vector3; radius: number; away: number } {
		const same = arrangement.beside && sameView(boxed(inView));
		const middle = same ? new Vector3(...same.middle) : inView.getCenter(new Vector3());
		const size = inView.getSize(new Vector3());
		const radius = same ? same.radius : Math.max(size.length() / 2, 0.05);
		if (fills) return { middle, radius, away: awayAround(size.toArray(), tall, aspect) };
		return { middle, radius, away: radius / Math.sin(Math.atan(tall * Math.min(1, aspect))) };
	}
	/** The camera where a look has it, about a point: of all things, if nothing else is said. Says how far away it is. */
	function aim(look: Look, aspect: number, about?: Vector3, moved: Shift = { x: 0, y: 0 }): number {
		const all = whole(aspect);
		const { radius } = all;
		const away = all.away / look.near;
		const turn = (look.turn * Math.PI) / 180;
		const lift = (look.lift * Math.PI) / 180;
		const half = away * tall;
		const middle = (about ?? all.middle).clone();
		middle.addScaledVector(new Vector3(Math.cos(turn), 0, -Math.sin(turn)), -moved.x * half);
		middle.addScaledVector(new Vector3(-Math.sin(turn) * Math.sin(lift), Math.cos(lift), -Math.cos(turn) * Math.sin(lift)), -moved.y * half);
		camera.aspect = aspect;
		camera.position.set(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)).multiplyScalar(away).add(middle);
		camera.near = Math.max(away - radius * 2, away / 100);
		camera.far = away + radius * 2;
		camera.lookAt(middle);
		camera.updateProjectionMatrix();
		light.stand(away * (1 - tall / tallOf(FIELD.figure)));
		return away;
	}
	/**
	 * Draws the other side into the mirror, if that is not there yet: when the clothes, the pose or the light are others, or
	 * the reader has gone around. It is drawn on the canvas of the view itself, which has all programs already. True: the
	 * view has to be drawn again, before anybody sees it.
	 */
	function reflect(): boolean {
		if (!mirror || !now?.person) return false;
		const { clientWidth: width, clientHeight: height } = mirror;
		const other = otherSide(now);
		if (reflected === other.turn || width === 0 || height === 0) return false;
		reflected = other.turn;
		renderer.setSize(width, height, false);
		// As large as the box of the figure lets it be: the view itself leaves room for turning.
		const { min, max } = bounds;
		const corners = [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z): Point => [x, y, z])));
		const aspect = width / height;
		const near = whole(aspect).away / awayFrom(corners, whole(aspect).middle.toArray(), other, tall, tall * aspect);
		aim({ ...other, near }, aspect);
		setSun();
		light.draw(camera, bounds, 0, MIRROR);
		Object.assign(mirror, { width: canvas.width, height: canvas.height });
		mirror.getContext('2d')!.drawImage(canvas, 0, 0);
		mirror.dataset.drawn = '';
		return true;
	}
	/** Draws, and goes on with the flames, which move while they burn. */
	function draw(): void {
		const { clientWidth: width, clientHeight: height } = canvas;
		if (!now || width === 0 || height === 0) return;
		// The lines need it on every screen.
		renderer.setPixelRatio(2);
		renderer.setSize(width, height, false);
		const near = nearIn(now.near, nearest, fitted.near);
		const centre = middleAt(now.near, nearest, part ? frameOf(part).middle : piece.getCenter(new Vector3()).toArray(), whole(width / height).middle.toArray());
		const farther = sides ? Math.max(1, awayBetween(sides, now.turn) / awayBetween(sides, fitted.turn)) : 1;
		const away = aim({ ...now, near: near / farther }, width / height, new Vector3(...centre), shifted(shift, near));
		// The body goes on where the picture ends: that end is soft.
		const cut = part !== null && nearest > 1 && now.near > (1 + nearest) / 2;
		canvas.toggleAttribute('data-above', cut && part!.high < 1.5);
		canvas.toggleAttribute('data-below', cut && part!.low > 0.3);
		// What hangs has no ground under it, but the figure beside it stands on one.
		const floorAt = now.person || arrangement.beside ? 0 : back.parent ? null : bounds.min.y;
		/** About a point of the screen, wherever it is seen from. */
		const wide = ((away * tall) / height) * 3.36;
		light.night(room.dark);
		const lights = lamp?.of.lights ?? [];
		const since = !room.calm && lights.some(({ waves }) => waves) ? performance.now() / 1000 : null;
		const burns = burnt();
		particles?.moment(burns.times);
		light.burn(over(worn, true));
		light.lamps({ on: lit, placed: placedAt(burns.since), lamps: lights.map(({ at, colour, strength, radius, exponent, gloss, waves }) => ({ at: new Vector3(...at).setY(at[1] + lamp!.up), colour: new Color(...colour).multiplyScalar(strength * (since === null ? 1 : wavingAt(since, waves))), radius, exponent, ...(gloss !== undefined && { gloss }) })) });
		const marked = () => {
			marks.draw(renderer, camera, wide);
			flames?.draw(renderer, camera, room.calm ? 0 : performance.now() / 1000, lit);
		};
		if (going.length > 0 || stirring) {
			const time = performance.now();
			// After a pause it goes on where it was.
			const since = Math.min(time - last, 200) / 1000;
			last = time;
			if (room.moving) gone += since;
			if (!tired) blown += since;
			for (const { turnTo } of going) turnTo(gone);
		}
		light.moment(room.calm ? null : blown);
		setSun();
		light.draw(camera, bounds, floorAt, MOVING);
		marked();
		delete canvas.dataset.still;
		clearTimeout(later);
		cancelAnimationFrame(frame);
		if ((room.moving && going.length > 0) || (!room.calm && ((lit > 0 && flames?.any()) || (stirring && !tired) || burns.goesOn))) {
			canvas.dataset.still = '';
			flicker();
			return;
		}
		later = window.setTimeout(() => {
			if (reflect()) return draw();
			setSun();
			const steps = light.steps(camera, bounds, floorAt, RESTING);
			const next = () => {
				if (!steps.next().done) frame = requestAnimationFrame(next);
				else {
					marked();
					canvas.dataset.still = '';
				}
			};
			next();
		}, 120);
	}
	/** Not where it is not seen. Where drawing is slow the flames stand still, so that the page stays usable. */
	let slow = 0;
	let pace = TURNS;
	function flicker(): void {
		const pause = (room.moving && going.length > 0) || (stirring && !tired) || burnt().goesOn ? pace : FLICKER;
		later = window.setTimeout(() => {
			frame = requestAnimationFrame(async () => {
				const { top, bottom } = canvas.getBoundingClientRect();
				if (bottom < 0 || top > innerHeight) return flicker();
				const began = performance.now();
				draw();
				// The time until the graphics are done, not only until they are told what to do.
				await drawnAll(renderer.getContext() as WebGL2RenderingContext);
				const took = performance.now() - began;
				// The page has as much time as the drawing. The reader wants to see it go round, so that does not end.
				pace = Math.max(TURNS, took);
				if (room.moving && going.length > 0) return;
				slow = took > FLICKER / 2 ? slow + 1 : 0;
				if (slow < 5 || room.calm) return;
				// What the wind moves stays where it is just now.
				if (stirring && !tired) [tired, slow] = [true, 0];
				else {
					stopped = burnt().times.on ?? null;
					room = { ...room, calm: true };
				}
				draw();
			});
		}, pause);
	}
	/** Draws the thing in other colours on a small canvas, as large as it goes, by day and with nothing beside it. It goes over the canvas of the view, which is drawn anew after it. */
	function small(parts: Part[], which: number, view: Pick<Look, 'turn' | 'lift'>, to: HTMLCanvasElement): void {
		// One that is not on the page says itself how large it is.
		const [width, height] = to.isConnected ? [to.clientWidth, to.clientHeight] : [to.width / 2, to.height / 2];
		if (!now || width === 0 || height === 0) return;
		colour(parts);
		for (const other of others) other.visible = false;
		const { min, max } = alone;
		const points = now.person ? pointsOf(parts[which]!) : [min.x, max.x].flatMap((x) => [min.y, max.y].flatMap((y) => [min.z, max.z].map((z): Point => [x, y, z])));
		const middle = new Box3().setFromPoints(points.map((p) => new Vector3(...p))).getCenter(new Vector3());
		const aspect = width / height;
		renderer.setPixelRatio(2);
		renderer.setSize(width, height, false);
		const near = whole(aspect).away / awayFrom(points, middle.toArray(), view, tall, tall * aspect);
		aim({ things: [], ...view, near: near / 1.04 }, aspect, middle);
		setSun();
		light.night(false);
		light.lamps(null);
		light.burn(over(parts, false));
		light.draw(camera, alone, now.person ? 0 : back.parent ? null : min.y, MIRROR);
		Object.assign(to, { width: canvas.width, height: canvas.height });
		to.getContext('2d')!.drawImage(canvas, 0, 0);
		for (const other of others) other.visible = true;
	}
	const samples = openSamples({
		isBusy: () => coming > 0,
		after: () => {
			colour(worn);
			draw();
			return drawnAll(renderer.getContext() as WebGL2RenderingContext);
		}
	});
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

	/** Figures in a movement: each with clothes and a skeleton of its own. */
	async function act(look: Look, from: Source & Pick<Required<Source>, 'acting'>, mine: number): Promise<Look> {
		const { acting } = from;
		const person = from.person!;
		const { openActing } = await import('./acting.ts');
		const moves = (gestures ??= openActing());
		const [movement, rest] = await Promise.all([moves.read(acting), pose(person.rest)]);
		const actors = await Promise.all(
			acting.roles.map(async ({ at, turn }, role) => {
				const wardrobe = moves.files(role);
				const own = await body(person.rest, role + 1);
				const clothes = filesOf(role === acting.reader ? look : { ...look, things: [] }, from.find, person);
				const worn: (Part & { path: string })[] = await Promise.all(clothes.map(async ({ file, shining }) => ({ path: file.path, file, thing: await wardrobe.load(file.path, own.skeleton), colours: [], shining })));
				const { face } = acting;
				const brows = face && worn.some((w) => w.path === face.model) ? [{ path: face.brows.path, thing: await wardrobe.load(face.brows.path, own.skeleton) }] : [];
				return { ...own, at, turn, worn, brows, tone: person.skins.find((s) => s.id === (role === acting.reader ? look.person?.skin : acting.other))?.rgb };
			})
		);
		if (mine !== asked) return look;
		const cast = await moves.cast(
			movement,
			actors.map(({ root, skeleton, worn, brows, at, turn }) => {
				for (const bone of skeleton.bones) bone.scale.set(1, 1, 1);
				stand({ root, skeleton }, rest, [], [at[0], at[2]]);
				root.rotation.y = (turn * Math.PI) / 180;
				return { root, skeleton, worn: [...worn, ...brows] };
			}),
			acting.face,
			() => mine === asked
		);
		await Promise.all([setFlames([], {}, 0, () => mine === asked), setParticles([], {}, 0, () => mine === asked)]);
		if (!cast || mine !== asked) return look;
		for (const part of [...scene.children]) if (part instanceof Group) scene.remove(part);
		for (const { root, worn, brows, tone } of actors) {
			colour(worn);
			scene.add(root, ...[...worn, ...brows].map((w) => w.thing.group));
			for (const { file, thing } of worn) {
				const skin = thing.materials.get(file.skin ?? -1);
				if (tone) skin?.material.color.setRGB(...tone);
				else skin?.material.color.copy(skin.colour);
			}
		}
		lamp = null;
		stirring = false;
		fills = false;
		lens(FIELD.figure);
		others = [];
		worn = [];
		wearer = null;
		marks.set([], 0);
		part = null;
		// All that the figures reach while it goes on, not the box around it, whose corners nobody reaches.
		const length = Object.values(movement.lengths).reduce((sum, s) => sum + s, 0);
		const reached: Point[] = [];
		for (const { worn } of actors) for (const { thing } of worn) thing.group.updateMatrixWorld(true);
		for (let i = 0; i < MOMENTS; i++) {
			cast.turnTo((length * i) / MOMENTS);
			for (const { root } of actors) root.updateMatrixWorld(true);
			for (const { worn } of actors) for (const { thing } of worn) thing.group.traverse((one) => one instanceof SkinnedMesh && reached.push(...someOf(one)));
		}
		const [least, most] = acting.box;
		// The box of the file is the farthest that counts.
		for (const point of reached) for (const i of [0, 1, 2] as const) point[i] = Math.min(most[i], Math.max(least[i], point[i]));
		bounds.set(new Vector3(...least), new Vector3(...most));
		if (reached.length > 0) bounds.setFromPoints(reached.map((p) => new Vector3(...p)));
		for (const box of [alone, inView, piece]) box.copy(bounds);
		if (made !== from) gone = 0;
		going = [cast];
		cast.turnTo(gone);
		const { clientWidth: width, clientHeight: height } = canvas;
		if (made !== from && width > 0 && height > 0) {
			// As near as the whole movement lets it be from the first side.
			const [aspect, high] = [width / height, tall * ROOM];
			const all = whole(aspect);
			sides = awayAt(reached, all.middle.toArray(), look.lift, high, high * aspect);
			look = turned({ ...look, near: all.away / awayBetween(sides, look.turn) }, {});
		}
		nearest = 1;
		fitted = { near: 1, of: '', turn: look.turn, lift: look.lift };
		shift = { x: 0, y: 0 };
		reflected = null;
		await light.prepare(camera);
		if (mine !== asked) return look;
		now = look;
		draw();
		made = from;
		samples.drop();
		void files.keep(new Set());
		return look;
	}

	/** Only the last one asked for is shown. The answer is the look with the distance from which it is seen, which the first view of a sample finds itself. */
	async function show(look: Look, from: Source): Promise<Look> {
		const mine = ++asked;
		if (from.acting && from.person) return act(look, from as Parameters<typeof act>[1], mine);
		const { find } = from;
		const person = look.person ? from.person : null;
		const posed = person?.poses.find((p) => p.id === look.person!.pose);
		const [who, stands] = await Promise.all([person ? body(person.rest) : null, posed ? pose(posed.path) : null]);
		// What nobody waits for any more is not loaded.
		if (mine !== asked) return look;
		const parts = filesOf(look, find, person);
		const all: Part[] = await Promise.all(
			parts.map(async ({ file, colours: pictures, shining }) => {
				const [thing, colours] = await Promise.all([files.load(file.path, who?.skeleton ?? null), coloursOf(pictures)]);
				return { file, thing, colours, shining };
			})
		);
		const round = all.some(({ file }) => file.turning) ? await import('./turning.ts') : null;
		if (mine !== asked) return look;
		lamp = null;
		sides = null;
		part = person && from.closer ? partOf(from.find(look.things[0]!.id).models[look.things[0]!.model]?.covers ?? []) : null;
		const { held, cells, beside } = arrangement;
		const guests = beside ? filesOf({ ...look, things: [] }, find, beside) : [];
		const guest = beside && (await body(beside.rest));
		const [stood, clothes] = guest
			? await Promise.all([pose(beside.poses[0]!.path), Promise.all(guests.map(({ file }) => files.load(file.path, guest.skeleton)))])
			: [null, []];
		if (mine !== asked) return look;
		for (const part of [...scene.children]) if (part instanceof Group) scene.remove(part);
		bounds.makeEmpty();
		fills = who !== null && from.filled === true;
		lens(fills ? FIELD.figure : FIELD.thing);
		if (who) bounds.copy(stand(who, stands, all.map((a) => a.thing), [0, 0]));
		const tone = person?.skins.find((s) => s.id === look.person!.skin)?.rgb;
		colour(all);
		for (const { file, thing } of all) {
			const skin = thing.materials.get(file.skin ?? -1);
			if (skin && tone) skin.material.color.setRGB(...tone);
			else skin?.material.color.copy(skin.colour);
			scene.add(thing.group);
			if (who) continue;
			thing.group.position.y = 0;
			bounds.expandByObject(thing.group);
		}
		const behind = who ? null : backOf(held, boxed(bounds));
		const lines = cells ? linesOf(held, cells) : [];
		const drawn = new Box3().setFromPoints(lines.flat().map((p) => new Vector3(...p)));
		const up = beside ? hang(held, Math.min(bounds.min.y, drawn.min.y)) : 0;
		if (!who) for (const { thing } of all) thing.group.position.y = up;
		const turning = all.flatMap(({ file, thing }) => {
			if (!file.turning) return [];
			if (!turners.has(thing)) turners.set(thing, round!.openTurner(thing, file.turning));
			return [turners.get(thing)!];
		});
		const own = all.find((a) => a.file.lamp)?.file.lamp;
		const flat = (own?.flames ?? []).filter(({ kind }) => from.flames?.[kind]);
		const placed = who ? [] : all.flatMap(({ file }) => (from.effects ? (file.effects ?? []) : []));
		await Promise.all([setFlames(flat, from.flames ?? {}, up, () => mine === asked), setParticles(placed, from.effects ?? {}, up, () => mine === asked)]);
		if (mine !== asked) return look;
		lamp = own ? { of: own, up } : null;
		going = who ? [] : turning;
		stirring = all.some(({ thing }) => thing.sheets?.stirs || [...thing.materials.values()].some(({ material }) => isStirring(material)));
		if (made !== from) [gone, blown, tired, slow, began, switched, stopped] = [0, 0, false, 0, performance.now(), null, null];
		bounds.translate(new Vector3(0, up, 0));
		alone.copy(bounds);
		if (behind) {
			back.position.set(...behind.middle).y += up;
			back.rotation.x = held === 'ceiling' ? Math.PI / 2 : 0;
			back.scale.set(...behind.size, 1);
			scene.add(back);
		}
		marks.set(lines, up);
		inView.copy(bounds);
		if (lines.length > 0) inView.union(drawn.translate(new Vector3(0, up, 0)));
		// A flame stands over the thing, and turns to the one who looks.
		for (const { kind, at } of flat) {
			const [wide, high] = from.flames![kind]!.size;
			inView.union(new Box3(new Vector3(at[0] - wide / 2, at[1] + up, at[2] - wide / 2), new Vector3(at[0] + wide / 2, at[1] + up + high, at[2] + wide / 2)));
		}
		for (const { effect, when, at } of placed) {
			const reach = when === 'off' ? null : particles!.reachOf(from.effects![effect]!);
			if (reach) for (const [x, y, z] of at) inView.union(new Box3(new Vector3(...reach[0]), new Vector3(...reach[1])).translate(new Vector3(x, y + up, z)));
		}
		if (guest) {
			const tone = beside.skins.find((s) => s.id === arrangement.tone)?.rgb;
			for (const [i, { group, materials }] of clothes.entries()) {
				const skin = materials.get(guests[i]!.file.skin ?? -1);
				if (tone) skin?.material.color.setRGB(...tone);
				else skin?.material.color.copy(skin.colour);
				scene.add(group);
			}
			const around = stand(guest, stood, clothes, besideAt(boxed(inView), from.turn ?? START.turn));
			bounds.union(around);
			inView.union(around);
		}
		// Smoke and light go on beyond the first view, which stays as it is. Beside a figure everything has one size.
		const first = whole(camera.aspect);
		for (const { thing: { group, sheets } } of all) {
			sheets?.follow(group);
			if (sheets && !guest) inView.union(sheets.box.clone().translate(group.position));
		}
		if (!guest) for (const { effect, when, at } of placed) {
			const reach = when === 'off' ? null : particles!.reachOf(from.effects![effect]!, true);
			if (reach) for (const [x, y, z] of at) inView.union(new Box3(new Vector3(...reach[0]), new Vector3(...reach[1])).translate(new Vector3(x, y + up, z)));
		}
		others = [...clothes.map((c) => c.group), ...(guest ? [guest.root] : []), ...(behind ? [back] : [])];
		await light.prepare(camera);
		if (mine !== asked) return look;
		if (made !== from) {
			nearest = 1;
			fitted = { near: 1, of: '', turn: look.turn, lift: look.lift };
		shift = { x: 0, y: 0 };
		}
		const inPose = look.person?.pose ?? '';
		const near = who || guest || all.length !== 1 ? undefined : all[0]!.file.near;
		if (near && made !== from) {
			piece.set(new Vector3(...near[0]), new Vector3(...near[1])).translate(new Vector3(0, up, 0));
			// As large as if there were nothing else. Zooming out shows all.
			look = turned({ ...look, near: (whole(camera.aspect).radius * 2) / Math.max(piece.getSize(new Vector3()).length(), 0.1) }, {});
			nearest = look.near;
			fitted = { ...fitted, near: look.near };
		} else if (made !== from && whole(camera.aspect).radius > first.radius) {
			piece.set(first.middle, first.middle);
			look = turned({ ...look, near: whole(camera.aspect).radius / first.radius }, {});
			nearest = look.near;
			fitted = { ...fitted, near: look.near };
		}
		if (from.closer && !guest && (made !== from || fitted.of !== inPose)) {
			const points = pointsOf(all[0]!);
			piece.setFromPoints(points.map((p) => new Vector3(...p)));
			const { clientWidth: width, clientHeight: height } = canvas;
			if (width > 0 && height > 0) camera.aspect = width / height;
			// One size for all that covers the same part, and room to go around it. Only what is larger is seen from farther away.
			const frame = part && frameOf(part);
			const distance = frame ? Math.max(...awayAt([...frame.points, ...points], frame.middle, fitted.lift, tall * 1.06, tall * 1.06 * camera.aspect)) : awayFrom(points, piece.getCenter(new Vector3()).toArray(), fitted, tall, tall * camera.aspect);
			const { near } = turned({ ...look, near: whole(camera.aspect).away / distance }, {});
			fitted = { ...fitted, near, of: inPose };
			if (made !== from) {
				look = { ...look, near };
				nearest = near;
			}
		}
		now = look;
		worn = all;
		wearer = who;
		reflected = null;
		draw();
		if (made === from) return look;
		made = from;
		samples.drop();
		// The thing before is not seen again soon. The figure and its poses stay.
		void files.keep(new Set([...parts, ...guests].flatMap(({ file, colours: pictures }) => [file.path, ...[...pictures.values()].flatMap((one) => one?.path ?? [])])));
		return look;
	}

	return {
		/** For the next `show`. */
		arrange(to: Arrangement): void {
			arrangement = to;
		},
		/** For the next `show`. Only a person has another side to show. */
		mirror(to: HTMLCanvasElement | null): void {
			mirror = to;
			reflected = null;
		},
		/** Before the first `show` of a thing that is not worn: how far its first view is turned from the usual one. */
		async face(look: Look, { find, seasons: table }: Source, usual: Pick<Look, 'turn' | 'lift'>): Promise<0 | 180> {
			seasons = table ?? seasons;
			const { file } = filesOf(look, find, null)[0]!;
			return dyedSide(facesOf(await files.load(file.path, null), file), usual);
		},
		/** Without `show` nothing changes but the light. */
		enter(to: Room): void {
			const before = lit;
			if (room.dark !== to.dark) reflected = null;
			if (room.on !== to.on && made) switched = performance.now();
			stopped = null;
			room = to;
			const goal = to.on ? 1 : 0;
			const takes = (to.calm ? 0 : (lamp?.of.fade ?? 0)) * 1000;
			const began = performance.now();
			const next = () => {
				const share = takes === 0 ? 1 : Math.min(1, (performance.now() - began) / takes);
				lit = before + (goal - before) * share;
				draw();
				if (share < 1 && room === to) requestAnimationFrame(next);
			};
			next();
		},
		async show(look: Look, from: Source): Promise<Look> {
			seasons = from.seasons ?? seasons;
			coming++;
			try {
				return await show(look, from);
			} finally {
				coming--;
			}
		},
		/**
		 * Draws one thing of what is shown in other colours, on a canvas of the page. `look`: with these colours. False: it is not
		 * shown any more, or nobody waits for it. Several are drawn a few at a time, so that the page stays quick.
		 */
		async sample(look: Look, from: Source, which: number, view: Pick<Look, 'turn' | 'lift'>, to: HTMLCanvasElement, signal: AbortSignal): Promise<boolean> {
			seasons = from.seasons ?? seasons;
			const parts: Part[] = await Promise.all(
				filesOf(look, from.find, look.person ? from.person : null).map(async ({ file, colours, shining }) => ({ file, thing: await files.load(file.path, wearer?.skeleton ?? null), colours: await coloursOf(colours), shining }))
			);
			return samples.add(signal, () => {
				if (parts.length !== worn.length || parts.some((p, i) => p.thing !== worn[i]!.thing)) return false;
				small(parts, which, view, to);
				return true;
			});
		},
		/** The colours that these dyes give to a thing, the one that covers the most of it first. `dyes`: their strips. */
		async tints(which: number, place: DyePlace, dyes: Map<string, string>): Promise<Map<string, string[]>> {
			const part = worn[which];
			const strips = await Promise.all([...dyes].map(async ([id, path]) => [id, await files.picture({ path, pattern: false })] as const));
			return part ? tintsOf(part.thing, part.file.places.filter((p) => p.place === place).map((p) => p.material), strips) : new Map();
		},
		/** Nothing is shown until the next `show`, and what is on its way does not come. */
		empty(): void {
			asked++;
			now = null;
			samples.drop();
			clearTimeout(later);
			cancelAnimationFrame(frame);
			renderer.setRenderTarget(null);
			renderer.clear();
		},
		/** The same things from another side: at once, without waiting for anything. */
		turnTo(look: Look, moved: Shift = shift): void {
			now = look;
			shift = moved;
			draw();
		},
		async close(): Promise<void> {
			asked++;
			now = null;
			samples.drop();
			sized.disconnect();
			clearTimeout(later);
			cancelAnimationFrame(frame);
			light.close();
			flames?.clear();
			particles?.close();
			await gestures?.close();
			marks.close();
			for (const part of back.children) if (part instanceof Mesh) for (const one of [part.geometry, part.material]) one.dispose();
			await files.keep(new Set());
			for (const one of await Promise.allSettled(bodies.values())) if (one.status === 'fulfilled') one.value.skeleton.dispose();
			for (const one of await Promise.allSettled(sheets.values())) if (one.status === 'fulfilled') one.value.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		}
	};
}
