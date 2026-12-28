import type { Gate, QuestOpening, Unlock } from '../../contracts/openings.ts';
import type { Claim, ClaimReason } from '../../contracts/systems.ts';
import type { EntityRef, LabelRow, Target, WebEntity } from '../../contracts/web.ts';

/** Invented features that a level or a quest unlocks, with every way in which something about them is open. */
const to = (type: EntityRef['type'], id: string): Target => ({ state: 'resolved', ref: { type, id } });
const named = (label: number) => ({ state: 'resolved', label }) as const;
const feature = (own: NonNullable<Unlock['feature']>): Unlock => ({ state: 'unresolved', feature: own });
const STALL = named(911);
const LETTERS = named(912);
const NAMELESS = { state: 'no_text', label: 913 } as const;

const AT_LEVEL: Unlock[] = [
	feature({ name: STALL, opens: [{ what: 'shop_items', count: 4 }, { what: 'recipes', count: 1, station: to('item', '2'), recipes: { state: 'candidate', refs: [{ state: 'unavailable' }] } }], use: null }),
	feature({ name: LETTERS, opens: null, use: 'send_direct_messages' })
];
const LISTED: QuestOpening[] = [
	{ as: 'step', stage: 1, unlock: feature({ name: NAMELESS, opens: [], use: null }) },
	{ as: 'reward', stage: null, unlock: to('item', '1') as Unlock }
];
const gate = (state: 'confirmed_source' | 'candidate', value: Gate, reasons: ClaimReason[] = []): Claim<Gate> => ({ state, value, reasons });
const GATES: Record<string, Claim<Gate>[]> = {
	'2': [
		gate('confirmed_source', { what: 'use', needs: { name: STALL }, by: [{ opener: { target: to('progression', '8'), level: 2 }, state: 'confirmed_source' }] }),
		gate('candidate', { what: 'use', by: [{ opener: { target: to('progression', '10'), level: 1 }, state: 'candidate' }] })
	],
	'3': [
		gate('candidate', { what: 'give_gifts', needs: { name: NAMELESS }, by: [{ opener: { target: to('quest', '82'), stage: 1, as: 'step' }, state: 'candidate' }] }),
		gate('candidate', { what: 'relationship', needs: { name: { state: 'no_text', label: 914 } }, by: [] }, ['opener_not_in_client_config'])
	]
};
export const withOpenings = (entities: WebEntity[]): WebEntity[] =>
	entities.map((e): WebEntity => {
		if (e.type === 'item' || e.type === 'character') return { ...e, openedBy: GATES[e.id] ?? null };
		if (e.type === 'quest')
			return { ...e, opens: e.id === '82' ? { state: 'candidate', value: LISTED, reasons: ['quest_lists_the_unlock_not_said_to_give_it'] } : null };
		if (e.type === 'progression' && e.id === '8')
			return { ...e, levels: e.levels.map((l) => (l.level === 2 ? { ...l, unlocks: [...l.unlocks, ...AT_LEVEL] } : l)) };
		return e;
	});
export const sampleOpeningLabels: LabelRow[] = [
	{ label: 911, locale: 'en', text: 'Sample stall' },
	{ label: 911, locale: 'ja', text: 'サンプルの露店' },
	{ label: 912, locale: 'en', text: 'Sample letters' }
];
