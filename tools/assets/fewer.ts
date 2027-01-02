/**
 * The free plan takes so many files, and each picture is one. What a reader hardly sees stays away.
 * If it gets tight again: the large pictures of dyes, blots and patterns are next, because they are nearly plain.
 */
import { placeOfFile, type ShownPicture } from '../../src/lib/contracts/assets.ts';
import type { Release } from './read.ts';

/** From this width on a picture is there only for the page of its thing. */
const LARGE = 1024;
/** So wide is what stands there until the model does, and on a weak device in its place. */
const ENOUGH = 512;
/** So wide is one that stays sharp in a list on a phone. A smaller one beside it would only be a file more, and the one that a list takes. */
const SHARP = 256;

/**
 * Without the large picture of each form that has a model: the model covers it as soon as it is drawn. It stays where no
 * other is wide enough, and its file where another thing shows it too. Also without what is smaller than a sharp small one
 * of the same form. `saved`: files.
 */
export function withoutCovered(release: Release): Release & { saved: number } {
	const { models } = release.index;
	const gone: ShownPicture[] = [];
	const pictures = Object.fromEntries(
		Object.entries(release.index.pictures).map(([key, lines]) => {
			const form = (l: { variant?: number }) => l.variant ?? 1;
			const covered = new Set((models[key] ?? []).map(form));
			const beside = (l: ShownPicture, fits: (width: number) => boolean) => lines.some((o) => form(o) === form(l) && o.season === l.season && fits(o.width));
			const isGone = (l: ShownPicture) =>
				(l.width < SHARP && beside(l, (w) => w === SHARP)) || (l.width >= LARGE && covered.has(form(l)) && beside(l, (w) => w >= ENOUGH && w < LARGE));
			gone.push(...lines.filter(isGone));
			return [key, lines.filter((l) => !isGone(l))];
		})
	);
	const kept = new Set(Object.values(pictures).flat().map(placeOfFile));
	const away = new Set(gone.map(placeOfFile).filter((place) => !kept.has(place)));
	const files = release.files.filter(({ to }) => !away.has(to));
	return { ...release, index: { ...release.index, pictures }, files, saved: release.files.length - files.length };
}
