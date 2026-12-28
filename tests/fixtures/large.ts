/** An invented release of the size of a whole game, and what a load of any projection takes. */
import type { DialogueTextRow, WebDialogue } from '../../src/lib/contracts/dialogue.ts';
import { LOCALES } from '../../src/lib/contracts/locales.ts';
import type { EntityRef, Target, TextRow, WebEntity, WebItem, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { sampleDialogues } from '../../src/lib/server/read-model/sample-dialogues.ts';
import type { ImportReport } from '../../tools/importer/import.ts';

let count = 0;
/** What a load takes. Each call is another release, also of the same projection. */
export function input(projection: WebProjection) {
	const projectedRecords: Record<string, number> = {};
	for (const { type } of [...projection.entities, ...projection.shops])
		projectedRecords[type] = (projectedRecords[type] ?? 0) + 1;
	const sha256 = String(++count).padStart(64, '0');
	const report = {
		status: 'accepted',
		fingerprint: sha256,
		manifest: { sha256, releaseKey: null, legacy: false, schemaVersion: 1, datasetRevision: 1, gameVersion: null },
		projectedRecords
	} as unknown as ImportReport;
	return { report, projection };
}
const none = { state: 'not_given' } as const;
const to = (type: EntityRef['type'], id: number): Target => ({ state: 'resolved', ref: { type, id: String(id) } });
const many = <T>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));
const ITEMS = 4000;
const QUESTS = 1500;
const RECIPES = 1000;
/** So many quests have a dialogue. */
const TOLD = 1400;
/** A few items have a name that readers do not get. */
const isWithheld = (i: number) => i < ITEMS && i % 200 === 7;
const PEOPLE = 300;
/** So many quests aim at the first person, and none of them is given by that person. */
export const AIMED = 400;
/** Speaks in every quest. */
export const SPEAKER = 20_000 + PEOPLE - 1;
/** The first person has a progression with so many levels, each with a text about it, and so has the house. */
export const LEVELS = 29;
const aim = (i: number): WebQuest['objectives'][number] => ({
	...sample.entities.find((e): e is WebQuest => e.type === 'quest' && e.objectives.length > 0)!.objectives[0]!,
	target: to('character', 20_000 + (i % PEOPLE && i < AIMED + 2 ? 0 : 1 + (i % (PEOPLE - 1)))),
	targetTags: null,
	targetMatches: null,
	hintArgs: null,
	things: null,
	numbers: null
});

/** An invented release of the size of a whole game. The first item is used by every quest. */
export function whole(gameVersion: string): WebProjection {
	const uses = many(QUESTS, (i): WebItem['uses'][number] => ({
		use: 'quest',
		match: 'item',
		target: to('quest', 10_000 + i),
		merchant: none,
		quantity: none,
		purchaseQuantity: none,
		preference: 'not_given'
	}));
	const entities: WebEntity[] = [
		...many(ITEMS, (i): WebItem => ({
			type: 'item',
			id: String(1 + i),
			maxStack: none,
			classification: [{ kind: 'rarity', label: { state: 'resolved', label: 1 + (i % 5) } }],
			acquisition: [],
			sell: [],
			uses: i === 0 ? uses : [uses[i % QUESTS]!],
			...(isWithheld(i) && { nameWithheld: true as const })
		})),
		...many(QUESTS, (i): WebQuest => ({
			type: 'quest',
			id: String(10_000 + i),
			questKind: i % 3 ? 'errand' : 'campaign',
			giver: to('character', 20_000 + (i % PEOPLE)),
			acceptCondition: 'unknown',
			repeatRule: 'unknown',
			errandGroup: null,
			objectives: [aim(i)],
			speakers: [to('character', SPEAKER)],
			completionRequires: null,
			progressions: [],
			rewards: [],
			...(i % 50 === 0 && { recipeUnlocks: { state: 'candidate' as const, reasons: [], value: [{ item: to('item', 100 + i), recipe: none }] } })
		})),
		...many(PEOPLE, (i): WebEntity => ({ type: 'character', id: String(20_000 + i), giftAccept: null, gifts: null, progressions: i === 0 ? [to('progression', 40_000)] : [] })),
		...many(RECIPES, (i): WebEntity => ({ type: 'recipe', id: String(30_000 + i), output: to('item', 1 + i), outputQuantity: none, options: [] })),
		...(['character', 'house'] as const).map((progressionKind, i): WebEntity => ({
			type: 'progression',
			id: String(40_000 + i),
			progressionKind,
			character: progressionKind === 'house' ? none : to('character', 20_000),
			levels: many(LEVELS, (l) => ({ level: l, points: none, rewards: null, unlocks: [], quests: [] }))
		}))
	];
	const WORDS = ['Moss', 'Lamp', 'Reed', 'Straw', 'Oak', 'Clay', 'Bell'];
	const texts = entities.flatMap(({ type, id }, i): TextRow[] => {
		if (type === 'recipe' || isWithheld(i)) return [];
		const ref = { type, id };
		const name = `${WORDS[i % 7]} ${WORDS[(i >> 3) % 7]} ${i}`;
		if (type === 'progression')
			return many(LEVELS, (position) =>
				LOCALES.map((locale): TextRow => ({ ref, part: { kind: 'level', position }, field: 'description', locale, text: `Words of level ${position} ${locale}` }))
			).flat();
		return [
			...(['en', 'ja', 'de', 'fr'] as const).map((locale) => ({ ref, part: null, field: 'name' as const, locale, text: `${name} ${locale}` })),
			{ ref, part: null, field: 'description' as const, locale: 'en' as const, text: 'Invented words about it. '.repeat(4) }
		];
	});
	return {
		release: { gameVersion },
		entities,
		shops: [],
		texts,
		templates: [],
		labels: many(5, (i) => ({ label: 1 + i, locale: 'en' as const, text: `Rarity ${1 + i}` })),
		kinds: [],
		textStates: [],
		dialogues: many(TOLD, (i): WebDialogue => ({ ...sampleDialogues[0]!, quest: String(10_000 + i), speakers: [to('character', SPEAKER), { player: true }, none].map((s) => ('player' in s ? s : { ...s, label: null })) as WebDialogue['speakers'] })),
		dialogueTexts: many(TOLD, (i) => LOCALES.map((locale): DialogueTextRow => ({ quest: String(10_000 + i), locale, texts: many(14, (n) => (n === 13 ? null : `Invented line ${n} ${locale}`)) }))).flat()
	};
}
