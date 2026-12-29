import { assetPath, type InstrumentLine } from '../../contracts/assets.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { EntityRef } from '../../contracts/web.ts';
import type { ForPlayer } from '../../songs/words.ts';
import type { PageSource } from '../read-model/source.ts';
import type { AssetSource } from './source.ts';

const itemRef = (id: string): EntityRef => ({ type: 'item', id });

/** What the page of a song says before anybody asks to hear it. null: there are no notes of it. */
export async function readHearable(assets: AssetSource, id: string) {
	const { scores, instruments } = await assets.index('scores', 'instruments');
	const score = scores[`item|${id}`];
	return score && instruments.length > 0 ? { sample: assets.sample } : null;
}
export type Hearable = NonNullable<Awaited<ReturnType<typeof readHearable>>>;
/** The numbers of the songs that can be heard, for a list of them. */
export async function readAllHearable(assets: AssetSource): Promise<string[]> {
	const { scores, instruments } = await assets.index('scores', 'instruments');
	return instruments.length > 0 ? Object.values(scores).map((s) => s.about.id) : [];
}

/** For the script of the player. null: no notes of something that readers may see. */
export async function readForPlayer(source: PageSource, assets: AssetSource, id: string, locale: Locale): Promise<ForPlayer | null> {
	const { scores, instruments } = await assets.index('scores', 'instruments');
	const score = scores[`item|${id}`];
	if (!score || (await source.entities([itemRef(id)])).length === 0) return null;
	const named = instruments.map(({ about }) => itemRef(about.id));
	const words = await source.words({ own: [], named, labels: [], kinds: [] }, locale);
	const names = new Map(words.texts.flatMap((t) => (t.field === 'name' && t.part === null ? [[t.ref.id, t] as const] : [])));
	const forPlayer = ({ about, file, media, beat, first, sounds }: InstrumentLine): ForPlayer['instruments'][number] => {
		const name = names.get(about.id);
		return {
			id: about.id,
			name: name?.text ?? `#${about.id}`,
			lang: name?.fallback ?? null,
			path: assetPath({ file, media }),
			beat,
			first,
			sounds: sounds.map((s) => ({ path: assetPath({ file: s.file, media: 'audio/mp4' }), bytes: s.bytes }))
		};
	};
	return { score: assetPath(score), instruments: instruments.map(forPlayer) };
}
