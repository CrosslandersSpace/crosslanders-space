import type { CalendarGuidance, GuideSteps, StatedRelation } from '../../contracts/quest-relations.ts';
import type { Target, TextRow, WebQuest } from '../../contracts/web.ts';

/** Invented quests with every kind of connection: a chain, quests side by side, a circle, and gaps. */
const to = (id: string): Target => ({ state: 'resolved', ref: { type: 'quest', id } });
const quest = (id: string, needs: Target[], relations: StatedRelation[] = [], levels: WebQuest['progressions'] = [], guideSteps: GuideSteps | null = null, calendarGuidance: CalendarGuidance | null = null): WebQuest => ({
	type: 'quest',
	id,
	questKind: 'side_quest',
	giver: { state: 'not_given' },
	acceptCondition: 'unknown',
	repeatRule: 'unknown',
	errandGroup: null,
	objectives: [],
	completionRequires: needs.map((target, stage) => ({ stage, target, conditional: false, tags: null, quantity: { state: 'given', value: 1 } })),
	progressions: levels,
	guideSteps,
	calendarGuidance,
	relations,
	rewards: []
});
const NAMES: [string, string, string | null][] = [
	['81', 'Invented Seeds', '架空の種'],
	['82', 'Invented Water', '架空の水'],
	['83', 'Invented Garden with a rather long name for a small box', '架空の庭、小さな枠には少し長すぎる名前'],
	['84', 'Invented Harvest', null],
	['85', 'Invented Tale', '架空の昔話'],
	['86', 'Invented Round', '架空の輪'],
	['87', 'Invented Round', '架空の輪']
];

export const sampleQuests: WebQuest[] = [
	quest('81', [], [], [{ target: { state: 'resolved', ref: { type: 'progression', id: '8' } }, level: 2 }]),
	quest('82', []),
	{ ...quest('83', [to('81'), to('82'), { state: 'unavailable' }], [], [], {
		state: 'confirmed_source',
		reasons: [],
		// The second stage names no quest.
		value: [
			{ stage: 0, quests: [to('81'), to('82')] },
			{ stage: 1, quests: [] },
			{ stage: 2, quests: [{ state: 'unavailable' }] }
		]
	}), speakers: [], recipeUnlocks: null },
	quest('84', [to('82')], [
		{ kind: 'narrative_transition', target: to('85') },
		{ kind: 'narrative_transition', target: { state: 'not_given' } }
	], [], null, {
		state: 'confirmed_source',
		reasons: [],
		value: [
			{ expression: 'tomorrow', target: to('4'), part: { kind: 'objective', position: 0 }, field: 'hint', ends: { kind: 'quest_completed', quest: to('85') } },
			{ expression: 'overnight', target: { state: 'unavailable' }, part: null, field: null, ends: { kind: 'unlock_owned', listedBy: [to('81')] } }
		],
		flag: true
	}),
	{ ...quest('85', [], [{ kind: 'unknown', target: to('81') }]), speakers: [{ state: 'resolved', ref: { type: 'character', id: '3' }, words: [{ state: 'resolved', label: 3 }] }], recipeUnlocks: null },
	{ ...quest('86', [to('87')]), speakers: [], statedPeriods: [{ period: 'daily', meaning: 'comes_again', about: 'beacon_offering' }] },
	quest('87', [to('86')]),
	// Without a name.
	quest('88', [to('87')])
];
export const sampleQuestTexts: TextRow[] = NAMES.flatMap(([id, en, ja]) =>
	(['en', 'ja'] as const).flatMap((locale): TextRow[] => {
		const text = locale === 'en' ? en : ja;
		return text === null ? [] : [{ ref: { type: 'quest', id }, part: null, field: 'name', locale, text }];
	})
);
