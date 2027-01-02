import type { Locale } from '../../src/lib/contracts/locales.ts';
import type { EntityRef, Slot, TextField, TextRow, WebCharacter, WebEntity, WebItem, WebProjection, WebQuest, WebRecipe } from '../../src/lib/contracts/web.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';

const said = (type: EntityRef['type'], id: string, field: TextField, texts: Partial<Record<Locale, string>>, part: TextRow['part'] = null) =>
	Object.entries(texts).map(([locale, text]) => ({ ref: { type, id }, part, field, locale: locale as Locale, text }));
const [goal, message] = [{ kind: 'objective', position: 0 }, { kind: 'message', position: 0 }] as const;
const level = (position: number) => ({ kind: 'level', position }) as const;

const find = <T extends WebEntity>(type: T['type'], id: string) => sample.entities.find((e) => e.type === type && e.id === id) as T;
const to = (type: EntityRef['type'], id: string) => ({ state: 'resolved', ref: { type, id } }) as const;
const unknown = { state: 'not_given' } as const;
const nameWithheld = true as const;
/** Two series without a name. The first is also a condition of recipe 43. */
const series = (label: number) => ({ kind: 'series', label: { state: 'no_text', label } }) as const;
/** Their names exist and are not for readers. Quest 41 is given by person 3, recipe 43 makes item 40 and needs it. */
const withheld: WebEntity[] = [
	{ ...find<WebItem>('item', '2'), id: '40', classification: [], acquisition: [], uses: [], systems: undefined, nameWithheld } as WebEntity,
	{ ...find<WebQuest>('quest', '88'), id: '41', giver: to('character', '3'), nameWithheld },
	{ ...find<WebCharacter>('character', '3'), id: '42', progressions: [], nameWithheld },
	{
		...find<WebRecipe>('recipe', '7'),
		id: '43',
		output: to('item', '40'),
		options: [{
			...find<WebRecipe>('recipe', '7').options[0]!,
			costs: [
				...['40', '1'].map((id): Slot => ({ kind: 'target', target: to('item', id), conditional: false, tags: [], quantity: unknown })),
				{ kind: 'condition', tags: [{ role: 'all', ...series(8).label }], matches: [to('item', '1')], quantity: unknown }
			]
		}]
	}
];

/** The sample with texts that are there in some languages only. What is not named here has no text at all. */
export const patchy: WebProjection = {
	...sample,
	entities: [
		...sample.entities.map((e): WebEntity => (e.type === 'item' && e.id === '1' ? { ...e, classification: [series(8), series(9)], withheld: ['description'] } : e)),
		...withheld
	],
	texts: [
		// Each field for itself: the name is there in English, the description only in French and Turkish.
		...said('item', '2', 'name', { en: 'Patchy Lantern', de: 'Flickenlaterne' }),
		...said('item', '2', 'description', { tr: 'Uydurma bir fener.', fr: 'Une lanterne inventée.' }),
		// Not in English.
		...said('character', '3', 'name', { 'zh-Hans': '虚构邻居', ko: '지어낸 이웃', de: 'Erfundener Nachbar' }),
		...said('character', '3', 'gift_hint', { it: 'Ama una luce inventata.' }),
		...said('progression', '8', 'description', { en: 'Invented words of a level.', tr: 'Uydurma seviye.' }, level(1)),
		...said('quest', '4', 'name', { ja: '架空の用事', it: 'Commissione inventata' }),
		...said('quest', '4', 'hint', { it: 'Raccogli le canne.' }, goal),
		...said('tutorial', '18', 'message_default', { pl: 'Możesz szybować.' }, message)
	],
	templates: [
		...sample.templates.filter((t) => t.ref.type === 'quest' && t.part?.position === 0),
		{ ref: { type: 'progression', id: '8' }, part: level(2), field: 'description', locale: 'fr', segments: ['Il faut ', null, ' roseaux.'] }
	]
};
