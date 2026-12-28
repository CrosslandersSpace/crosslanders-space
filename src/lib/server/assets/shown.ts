import { assetPath, type DyePlace } from '../../contracts/assets.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { EntityRef } from '../../contracts/web.ts';
import { dyesFor } from '../../models/dyes.ts';
import type { Shown } from '../../models/scene.ts';
import type { PageSource } from '../read-model/source.ts';
import type { AssetSource } from './source.ts';

/** What the page of an item says before anybody asks for the model. null: there is none, and the page says nothing. */
export async function readModelFacts(assets: AssetSource, id: string) {
	const models = (await assets.index()).models[`item|${id}`];
	return models ? { bytes: models[0]!.bytes, differs: models[0]!.differs, sample: assets.sample } : null;
}
export type ModelFacts = NonNullable<Awaited<ReturnType<typeof readModelFacts>>>;

/** For the script of the viewer. null: no model of something that readers may see. */
export async function readShown(source: PageSource, assets: AssetSource, id: string, locale: Locale): Promise<Shown | null> {
	const index = await assets.index();
	const models = index.models[`item|${id}`];
	const thing: EntityRef = { type: 'item', id };
	if (!models || (await source.entities([thing])).length === 0) return null;
	const settings = (await source.systemsOf('dye', [id])).flatMap(({ systems }) => systems.dye ?? []);
	const fitting = new Map<DyePlace, string[]>();
	for (const { place } of models.flatMap((m) => m.dye)) if (!fitting.has(place)) fitting.set(place, dyesFor(place, settings, index.dyes));
	const wanted = new Set([...fitting.values()].flat());
	const dyes = index.dyes.filter((d) => wanted.has(d.id));
	const named: EntityRef[] = [thing, ...dyes.map((d): EntityRef => ({ type: 'item', id: d.id }))];
	const words = await source.words({ own: [], named, labels: [], kinds: [] }, locale);
	const names = new Map(words.texts.flatMap((t) => (t.field === 'name' && t.part === null ? [[t.ref.id, t.text]] : [])));
	const nameOf = (of: string) => names.get(of) ?? `#${of}`;
	return {
		id,
		name: nameOf(id),
		models: models.map((m) => ({
			path: assetPath(m),
			bytes: m.bytes,
			box: m.box,
			differs: m.differs,
			places: m.dye.map((d) => ({ ...d, dyes: fitting.get(d.place)! }))
		})),
		dyes: Object.fromEntries(dyes.map((d) => [d.id, { name: nameOf(d.id), path: assetPath({ file: d.file, media: 'image/png' }) }]))
	};
}
