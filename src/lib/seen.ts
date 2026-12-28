import type { SeenFact, SeenInGame, SeenWhat } from './contracts/seen.ts';

/** The answers of a record to some questions, in the order of the export. `at`: only about this entry of a list. */
export const seenOf = ({ seenInGame }: SeenInGame, what: readonly SeenWhat[], at: number[] | null = null): SeenFact[] =>
	(seenInGame ?? []).filter((f) => what.includes(f.what) && (at === null || at.join() === f.place?.join()));

export const hasChecked = (facts: SeenFact[]) => facts.some((f) => f.answers.some((a) => a.state === 'confirmed_observation'));

/** The part of a page about an item that each question belongs to. Without that part, its answers have one of their own. */
const SYSTEM_OF = {
	on_floor: ['placement'],
	on_wall: ['placement'],
	on_ceiling: ['placement'],
	on_table: ['placement'],
	at_waystation: ['placement'],
	footprint_width: ['footprint'],
	footprint_depth: ['footprint'],
	same_speed_as: ['mount'],
	stated_source: ['emote', 'mount'],
	back_next_day: ['resource'],
	can_be_given: ['offering'],
	points_added: ['offering']
} as const satisfies Partial<Record<SeenWhat, string[]>>;
type System = (typeof SYSTEM_OF)[keyof typeof SYSTEM_OF][number];
/** Which part of `systems` shows the answers to a question. null: none does. */
export const seenAt = (what: SeenWhat, systems: { [K in System]?: unknown } | undefined): System | null =>
	(SYSTEM_OF as Partial<Record<SeenWhat, readonly System[]>>)[what]?.find((s) => systems?.[s] !== undefined) ?? null;
export const isOfSystem = (what: SeenWhat) => Object.hasOwn(SYSTEM_OF, what);
