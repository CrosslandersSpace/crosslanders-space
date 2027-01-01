import { assetPath, type AssetIndex, type BodyLine, type DyePlace, FLAMES, type Form, type Lack, LUNKER, type ModelLine, RARITIES, type ShownPicture } from '../../contracts/assets.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { EntityRef } from '../../contracts/web.ts';
import type { Acting, Face } from '../../models/acting.ts';
import { dyesFor, SHOW_DYES } from '../../models/dyes.ts';
import { placeOf } from '../../models/footprint.ts';
import { filesOf } from '../../models/outfit.ts';
import type { Dyed, Model, ModelFile, Person, PlacedEffect, Shown, Wardrobe } from '../../models/scene.ts';
import type { PageSource } from '../read-model/source.ts';
import type { AssetSource } from './source.ts';

const modelOf = (line: ModelLine | BodyLine, dyesOf: (place: DyePlace) => string[]): Model => {
	const fileOf = (m: Pick<ModelLine, 'file' | 'bytes' | 'dye' | 'skin' | 'pattern' | 'glow'>): ModelFile => ({
		path: assetPath({ file: m.file, media: line.media }),
		bytes: m.bytes,
		places: m.dye.map((d) => ({ ...d, dyes: dyesOf(d.place) })),
		skin: m.skin ?? null,
		pattern: m.pattern ?? [],
		...(m.glow && { glow: m.glow })
	});
	const sizeOf = (box: ModelLine['box']) => Math.max(...box[1].map((most, i) => most - box[0][i]!));
	// Only where the thing would be lost in what goes on around it.
	const near = line.own_box && sizeOf(line.box) > 2 * sizeOf(line.own_box) ? line.own_box : null;
	return { ...fileOf(line), box: line.box, ...(near && { near }), differs: line.differs, covers: line.covers ?? [], withHat: line.with_hat ? fileOf(line.with_hat) : null, form: { stage: line.stage ?? null, rarity: line.rarity ?? null } };
};
/** What the figure is made of. */
const FIGURE = ['poses', 'skins', 'fills'] as const;
type Figure = Pick<AssetIndex, (typeof FIGURE)[number]>;
/** The figure for something that is worn. null: it is not worn, or there is no figure with its skeleton. */
function personFor(line: Pick<ModelLine, 'skeleton' | 'about'>, { poses, skins, fills }: Figure): Person | null {
	const rest = poses.find((p) => p.id === 'rest');
	const others = poses.filter((p) => p !== rest);
	if (!rest || others.length === 0 || line.skeleton !== rest.file) return null;
	const pathOf = (file: string) => assetPath({ file, media: 'model/gltf-binary' });
	return {
		rest: pathOf(rest.file),
		// Standing comes first.
		poses: others.sort((a, b) => Number(b.id === 'stand') - Number(a.id === 'stand')).map(({ id, file }) => ({ id, path: pathOf(file) })),
		skins,
		fills: fills.filter((f) => f.skeleton === rest.file && f.about.id !== line.about.id).map((f) => modelOf(f, () => []))
	};
}

const strip = (file: string) => assetPath({ file, media: 'image/png' });
const dyedWith = ({ file, pattern, accent, glow }: AssetIndex['dyes'][number]): Dyed => ({ path: strip(file), pattern: pattern && strip(pattern), accent, ...(glow && { glow }) });

/** The figure as it is without anything of the reader. */
const besideFor = (index: Figure) => personFor({ skeleton: index.poses.find((p) => p.id === 'rest')?.file ?? null, about: { type: 'item', id: '' } }, index);
/** All that is loaded for a figure in its first pose. */
const bytesOf = (person: Person, { poses }: Figure, files: ModelFile[]) =>
	[...files, ...poses.filter((p) => p.id === 'rest' || assetPath({ file: p.file, media: 'model/gltf-binary' }) === person.poses[0]!.path)].reduce((sum, f) => sum + f.bytes, 0);

export const hasFigure = async (assets: AssetSource) => (await assets.index('poses')).poses.length > 1;
/** null: there is no figure. Which dye fits is not in here: the boards know it. */
export async function readWardrobe(assets: AssetSource): Promise<Wardrobe | null> {
	const index = await assets.index();
	const skeleton = index.poses.find((p) => p.id === 'rest')?.file ?? null;
	const person = besideFor(index);
	if (!person) return null;
	const worn = Object.entries(index.models).flatMap(([key, [line]]) => (line!.skeleton === skeleton ? [[key.slice('item|'.length), modelOf(line!, () => [])] as const] : []));
	const pictures = worn.flatMap(([id]) => {
		const smallest = [...(index.pictures[`item|${id}`] ?? [])].sort((a, b) => a.width - b.width)[0];
		return smallest ? [[id, assetPath(smallest)] as const] : [];
	});
	return { person, models: Object.fromEntries(worn), dyes: Object.fromEntries(index.dyes.map((d) => [d.id, dyedWith(d)])), pictures: Object.fromEntries(pictures) };
}

/** What the page of an item says before anybody asks for the model. null: there is none, and the page says nothing. */
export async function readModelFacts(assets: AssetSource, id: string) {
	const index = await assets.index('models', 'lamps', ...FIGURE);
	const line = index.models[`item|${id}`]?.[0];
	if (!line) return null;
	const model = modelOf(line, () => []);
	const person = personFor(line, index);
	// All that is loaded for the first picture.
	const from = { turn: 0, lift: 0, near: 1 };
	const files = filesOf({ things: [{ id, model: 0, dyes: {} }], ...from }, () => ({ models: [model], dyes: {} }), person).map((f) => f.file);
	const beside = line.skeleton === null ? besideFor(index) : null;
	return {
		bytes: person ? bytesOf(person, index, files) : files.reduce((sum, f) => sum + f.bytes, 0),
		differs: model.differs,
		sample: assets.sample,
		worn: line.skeleton !== null,
		/** In the dark. `switch`: it can be turned on and off. */
		lamp: ((lamps) => (lamps.some((l) => l?.switch) ? ('switch' as const) : lamps.some(Boolean) ? ('glow' as const) : null))(line.skeleton === null ? index.models[`item|${id}`]!.map((m) => index.lamps[m.file]) : []),
		/** Of the figure that shows the size of a thing. null: there is none, or the thing is worn itself. */
		beside: beside && bytesOf(beside, index, clothesOf(beside)),
		acting: null as { roles: number; lacks: Lack[] } | null
	};
}
export type ModelFacts = NonNullable<Awaited<ReturnType<typeof readModelFacts>>>;
/** What a figure wears that has nothing of its own on. */
const clothesOf = (person: Person) => filesOf({ things: [], turn: 0, lift: 0, near: 1 }, () => ({ models: [], dyes: {} }), person).map((f) => f.file);

/** The same for a gesture, which has no model but a movement. null: nothing is known of how it moves. */
export async function readMotionFacts(assets: AssetSource, id: string): Promise<ModelFacts | null> {
	const index = await assets.index('motions', ...FIGURE);
	const motion = index.motions[id];
	const person = motion && besideFor(index);
	if (!person || motion.skeleton !== index.poses.find((p) => p.id === 'rest')!.file) return null;
	return { bytes: motion.bytes + bytesOf(person, index, clothesOf(person)), differs: [], sample: assets.sample, worn: true, lamp: null, beside: null, acting: { roles: motion.roles.length, lacks: motion.lacks } };
}
/** How a gesture moves, and the face of the head that the standard figure has. */
function actingOf({ motions, faces }: AssetIndex, id: string, person: Person): Acting & { face: Face | null } {
	const { file, roles, box, view, lacks } = motions[id]!;
	const pathOf = (name: string) => assetPath({ file: name, media: 'model/gltf-binary' });
	const head = Object.entries(faces).find(([of]) => clothesOf(person).some((f) => f.path === pathOf(of)));
	const face = head && { model: pathOf(head[0]), eyes: { path: strip(head[1].eyes.file), material: head[1].eyes.material }, mouth: { path: strip(head[1].mouth.file), material: head[1].mouth.material }, brows: { path: pathOf(head[1].brows.file), left: strip(head[1].brows.left.file), right: strip(head[1].brows.right.file) } };
	return { path: pathOf(file), roles, box, view, lacks, face: face ?? null };
}

/** The thing that a dye is shown on. null: it is no dye, nothing of `on` takes it, or it has several strips and nothing says which one is meant. */
export async function readDyeSample(source: PageSource, assets: AssetSource, dye: string, on = SHOW_DYES): Promise<string | null> {
	const index = await assets.index();
	const strips = index.dyes.filter((d) => d.id === dye);
	if (strips.length !== 1) return null;
	const there = on.filter((id) => index.models[`item|${id}`]?.[0]!.dye.some((d) => d.place === 'item'));
	const settings = new Map((await source.systemsOf('dye', there)).map(({ id, systems }) => [id, systems.dye ?? []]));
	return there.find((id) => dyesFor('item', settings.get(id) ?? [], strips).length > 0) ?? null;
}
/** Its name, for the line below the picture. */
export async function nameOfThing(source: PageSource, id: string, locale: Locale): Promise<string> {
	const { texts } = await source.words({ own: [], named: [{ type: 'item', id }], labels: [], kinds: [] }, locale);
	return texts.find((t) => t.ref.id === id && t.field === 'name' && t.part === null)?.text ?? `#${id}`;
}
/** A dye on its sample. Nothing else can be chosen there. */
async function readDyed(source: PageSource, assets: AssetSource, dye: string, locale: Locale, showOn?: string[]): Promise<Shown | null> {
	const on = await readDyeSample(source, assets, dye, showOn);
	const shown = on && (await readShown(source, assets, on, locale));
	if (!shown) return null;
	const { places, ...model } = shown.models[0]!;
	const own = shown.dyes[dye]!;
	return { ...shown, name: `${shown.name} (${own.name})`, models: [{ ...model, places: places.map((p) => ({ ...p, dyes: [] })) }], dyes: { [dye]: own }, dyed: { item: dye } };
}

/** For the script of the viewer. null: no model of something that readers may see. */
export async function readShown(source: PageSource, assets: AssetSource, id: string, locale: Locale, showOn?: string[]): Promise<Shown | null> {
	const index = await assets.index();
	const models = index.models[`item|${id}`];
	const thing: EntityRef = { type: 'item', id };
	if ((await source.entities([thing])).length === 0) return null;
	if (!models && index.motions[id]) {
		const person = besideFor(index);
		if (!person) return null;
		return { id, name: await nameOfThing(source, id, locale), models: [], dyes: {}, person, acting: actingOf(index, id, person) };
	}
	if (!models) return readDyed(source, assets, id, locale, showOn);
	const systems = await Promise.all((['placement', 'footprint'] as const).map(async (system) => (await source.systemsOf(system, [id]))[0]?.systems));
	const settings = (await source.systemsOf('dye', [id])).flatMap(({ systems }) => systems.dye ?? []);
	const fitting = new Map<DyePlace, string[]>();
	for (const { place } of models.flatMap((m) => m.dye)) if (!fitting.has(place)) fitting.set(place, dyesFor(place, settings, index.dyes));
	const kinds = new Set(models.flatMap((m) => index.lamps[m.file]?.flames.map((f) => f.kind) ?? []));
	// What is made of particles stands in the place of the one flame that there was before.
	const burning = new Set(Object.values(index.effects).flatMap((e) => (e.when === 'on' && e.kind ? [e.kind] : [])));
	const effectsOf = (file: string): PlacedEffect[] =>
		Object.entries(index.effects).flatMap(([effect, { when, kind, things }]) => {
			const at = kind ? (index.lamps[file]?.flames.filter((f) => f.kind === kind).map((f) => f.at) ?? []) : things?.[id] ? [things[id]] : [];
			return at.length > 0 ? [{ effect, when, at }] : [];
		});
	const effects = new Map(models.flatMap((m) => (m.skeleton === null ? [[m.file, effectsOf(m.file)] as const] : [])));
	const playing = new Set([...effects.values()].flat().map((e) => e.effect));
	const wanted = new Set([...fitting.values()].flat());
	const dyes = index.dyes.filter((d) => wanted.has(d.id));
	const named: EntityRef[] = [thing, ...dyes.map((d): EntityRef => ({ type: 'item', id: d.id }))];
	const words = await source.words({ own: [], named, labels: [], kinds: [] }, locale);
	const names = new Map(words.texts.flatMap((t) => (t.field === 'name' && t.part === null ? [[t.ref.id, t.text]] : [])));
	const nameOf = (of: string) => names.get(of) ?? `#${of}`;
	return {
		id,
		name: nameOf(id),
		models: models.map((m) => ({ ...modelOf(m, (place) => fitting.get(place) ?? []), ...(m.skeleton === null && index.lamps[m.file] && { lamp: index.lamps[m.file] }), ...(m.skeleton === null && index.turns[m.file] && { turning: index.turns[m.file] }), ...(effects.get(m.file)?.length && { effects: effects.get(m.file)! }) })),
		...(index.views[`item|${id}`] && { view: index.views[`item|${id}`] }),
		flames: Object.fromEntries(FLAMES.flatMap((kind) => (kinds.has(kind) && !burning.has(kind) && index.flames[kind] ? [[kind, { ...index.flames[kind], shape: assetPath(index.flames[kind].shape), noise: assetPath(index.flames[kind].noise) }]] : []))),
		...(playing.size > 0 && { effects: Object.fromEntries([...playing].map((name) => [name, { parts: index.effects[name]!.parts, pictures: Object.fromEntries(Object.entries(index.effects[name]!.pictures).map(([of, file]) => [of, assetPath(file)])) }])) }),
		...(index.season && { seasons: assetPath({ file: index.season, media: 'application/json' }) }),
		dyes: Object.fromEntries(dyes.map((d) => [d.id, { name: nameOf(d.id), ...dyedWith(d) }])),
		person: personFor(models[0]!, index),
		...(models[0]!.skeleton === null && { beside: besideFor(index), ...placeOf({ ...systems[0], ...systems[1] }), ...(models[0]!.on === 'ceiling' && { below: true }) })
	};
}

/** For a thing beside its price or in a list: only pictures made for it, because a large one costs more than it shows. */
export async function readSmallPictures(assets: AssetSource, ids: string[]): Promise<Record<string, Picture>> {
	const found = await readPictures(assets, ids, 128);
	return Object.fromEntries(Object.entries(found).filter(([, { width }]) => width <= 256));
}

export type Picture = { path: string; width: number; height: number };
/** One picture for each of these items that has some: the smallest that is at least so wide, or else the widest. */
export async function readPictures(assets: AssetSource, ids: string[], width: number): Promise<Record<string, Picture>> {
	// Most pages show none.
	if (ids.length === 0) return {};
	const { pictures } = await assets.index('pictures');
	return Object.fromEntries(
		ids.flatMap((id) => {
			const one = pictureOf(pictures, id, width);
			return one ? [[id, one] as const] : [];
		})
	);
}
export function pictureOf(pictures: AssetIndex['pictures'], id: string, width: number): Picture | null {
	return sized(usualOf(pictures[`item|${id}`]), width);
}
/** Of a find in one grade, by "item.grade". What looks the same in every grade has one picture for all. A look that is known only of other grades is left out: it would be wrong. */
export async function readGradePictures(assets: AssetSource, slots: [id: string, grade: number][], width: number): Promise<Record<string, Picture>> {
	if (slots.length === 0) return {};
	const { pictures } = await assets.index('pictures');
	return Object.fromEntries(
		slots.flatMap(([id, grade]) => {
			const all = pictures[`item|${id}`] ?? [];
			const own = all.filter((p) => p.rarity === (RARITIES[grade] ?? LUNKER));
			const one = sized(own.length > 0 ? own : all.filter((p) => p.rarity === undefined), width);
			return one ? [[`${id}.${grade}`, one] as const] : [];
		})
	);
}
/** The first of its looks. They stand in order. */
const usualOf = (lines: ShownPicture[] = []) => lines.filter((p) => p.rarity !== LUNKER).filter((p, _, all) => p.variant === all[0]!.variant);
const sized = (lines: ShownPicture[], width: number): Picture | null => {
	const own = [...lines].sort((a, b) => a.width - b.width);
	const one = own.find((p) => p.width >= width) ?? own.at(-1);
	return one ? { path: assetPath(one), width: one.width, height: one.height } : null;
};

/** One of the looks of a thing. `usual`: it stands for the thing in general. `model`: which of its models looks so. */
export type Look = Form & { number: number; small: Picture; large: Picture; usual: boolean; model: number | null };
/** The grades and stages of a thing, each with its own picture: none if all look the same. One alone is said only if it is not the usual one. */
export async function readLooks(assets: AssetSource, id: string): Promise<Look[]> {
	const { pictures, models } = await assets.index('pictures', 'models');
	const [usual] = usualOf(pictures[`item|${id}`]);
	const looks = [...Map.groupBy(pictures[`item|${id}`] ?? [], (p) => p.variant ?? 1)].sort(([a], [b]) => a - b).map(([number, lines]): Look => {
		const { stage = null, rarity = null } = lines[0]!;
		const [small, large] = [sized(lines, 160)!, sized(lines, 1024)!];
		const model = (models[`item|${id}`] ?? []).findIndex((m) => (m.variant ?? 1) === number);
		return { stage, rarity, number, small, large, usual: lines[0] === usual, model: model < 0 ? null : model };
	});
	return new Set(looks.map((l) => l.large.path)).size > 1 || (looks.length > 0 && !looks[0]!.usual) ? looks : [];
}
