import { assetPath } from '../../contracts/assets.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { Nature } from '../../contracts/lore.ts';
import type { EntityRef } from '../../contracts/web.ts';
import type { AssetSource } from '../assets/source.ts';
import type { PageSource } from '../read-model/source.ts';
import { readFirstSteps } from './first-steps.ts';

/*
 * The stories that the quests tell, in the only orders that the game has: its path through the first quests, and the
 * levels that list a quest. A title can tell what happens, so only the story that the reader has chosen is sent.
 */

/** `level`: the one that lists it. `told`: its dialogue can be read. */
export type Chapter = { ref: EntityRef; level: number | null; told: boolean };
/** `path`: the first quests in the order of the game. `levels`: those that the levels of a character list. `open`: nothing gives them a place. */
export type StoryPart = { from: 'path' | 'levels' | 'open'; whose: { ref: EntityRef } | null; chapters: Chapter[] };
export type Portrait = { path: string; width: number; height: number };
export type Story = { of: EntityRef | null; portrait: Portrait | null; parts: StoryPart[] };
export type Teller = {
	ref: EntityRef;
	/** null: the game files do not say. */
	nature: NonNullable<Nature['value']> | null;
	portrait: Portrait | null;
};
export type Stories = { /** How many quests the main story has. */ main: number; tellers: Teller[] };
/** `main`, or the ID of a character. */
export type StoryChoice = string;

const MAX_MAIN = 500;
/** Of the characters, by their ID. */
export type Portraits = Map<string, Portrait>;
export async function portraitsOf(assets: AssetSource): Promise<Portraits> {
	const { pictures } = await assets.index();
	return new Map(
		Object.entries(pictures).flatMap(([key, [line]]) => {
			const id = key.split('character|')[1];
			return id && line ? [[id, { path: assetPath(line), width: line.width, height: line.height }] as const] : [];
		})
	);
}

type Levels = { who: EntityRef; quests: { id: string; level: number }[] };

async function levelsOf(source: PageSource): Promise<Levels[]> {
	const own = (await source.progressions()).flatMap(({ id, character: c }) => (c.state === 'resolved' ? [{ id, who: c.ref }] : []));
	const whose = new Map(own.map(({ id, who }) => [id, who]));
	return (await source.progressionRecords(own.map((o) => o.id))).map(({ record }) => {
		const seen = new Set<string>();
		const quests = [...record.levels]
			.sort((a, b) => a.level - b.level)
			.flatMap(({ level, quests }) =>
				quests.flatMap((t) => {
					if (t.state !== 'resolved' || seen.has(t.ref.id)) return [];
					seen.add(t.ref.id);
					return [{ id: t.ref.id, level }];
				})
			);
		return { who: whose.get(record.id)!, quests };
	});
}
const mainQuests = async (source: PageSource, locale: Locale) => (await source.names({ type: 'quest', questKind: 'campaign' }, locale, 0, MAX_MAIN)).ids;

/** Everybody with levels of their own or with a portrait. */
export async function readTellers(source: PageSource, portraits: Portraits, locale: Locale): Promise<Stories> {
	const ids = new Set([...(await levelsOf(source)).map((l) => l.who.id), ...portraits.keys()]);
	const people = await source.entities([...ids].map((id) => ({ type: 'character', id })));
	const tellers = people.flatMap((e): Teller[] =>
		e.type === 'character' ? [{ ref: { type: 'character', id: e.id }, nature: e.nature?.value ?? null, portrait: portraits.get(e.id) ?? null }] : []
	);
	return { main: (await mainQuests(source, locale)).length, tellers };
}

/** null: there is no such story, and nobody of that ID to meet. */
export async function readStory(source: PageSource, portraits: Portraits, choice: StoryChoice, locale: Locale): Promise<Story | null> {
	const levels = await levelsOf(source);
	const parts: { from: StoryPart['from']; whose: EntityRef | null; quests: { id: string; level: number | null }[] }[] = [];
	let of: EntityRef | null = null;
	if (choice === 'main') {
		const path = await readFirstSteps(source, null);
		// What only asks for others tells nothing itself.
		const left = new Set((await mainQuests(source, locale)).filter((id) => id !== path?.guide.id && id !== path?.list?.id));
		const take = <Q extends { id: string }>(quests: Q[]) => quests.filter((q) => left.delete(q.id));
		const onPath = path?.parts.flatMap((p) => p.entries.flatMap((e) => e.step?.ref.id ?? [])) ?? [];
		parts.push({ from: 'path', whose: null, quests: take(onPath.map((id) => ({ id, level: null }))) });
		for (const { who, quests } of levels) parts.push({ from: 'levels', whose: who, quests: take(quests) });
		parts.push({ from: 'open', whose: null, quests: [...left].map((id) => ({ id, level: null })) });
	} else {
		const own = levels.filter((l) => l.who.id === choice);
		if (own.length === 0 && !portraits.has(choice)) return null;
		of = { type: 'character', id: choice };
		if ((await source.entities([of])).length === 0) return null;
		for (const { who, quests } of own) parts.push({ from: 'levels', whose: who, quests });
	}
	const told = new Set(await source.withDialogue(parts.flatMap((p) => p.quests.map((q) => q.id))));
	const filled = parts.filter((p) => p.quests.length > 0);
	if (!of && filled.length === 0) return null;
	return {
		of,
		portrait: (of && portraits.get(of.id)) ?? null,
		parts: filled.map(({ from, whose, quests }) => ({
			from,
			whose: whose && { ref: whose },
			chapters: quests.map(({ id, level }) => ({ ref: { type: 'quest', id }, level, told: told.has(id) }))
		}))
	};
}
