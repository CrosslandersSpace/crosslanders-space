import type { Quantity, Slot, Target } from '../../contracts/web.ts';
import type { ProgressionOutline } from './source.ts';

/** What the tile of a quest shows besides its name, made once for all quests of a release. */
export type Brings = {
	/** Things that it gives, each once. */
	gives: { target: Target; quantity: Quantity }[];
	/** How many more there are: also what is one of several things, or only meets a condition. */
	more: number;
	/** The level that lists it. `friend`: a friendship with the one who gives it. That of anyone else is not there, because the tile would not say whose. */
	level: { level: number; friend: boolean } | null;
};
/** `rewards`: as one list. */
export type QuestRow = { id: string; giver: Target; rewards: Slot[]; levels: { target: Target; level: number; character: ProgressionOutline['character'] }[] };
/** On one tile. The rest is a number: the quest itself says all. */
const MOST = 4;

function bringsOf({ giver, rewards, levels }: QuestRow): Brings {
	const things = rewards.flatMap((s) => (s.kind === 'target' && s.target.state === 'resolved' && !s.conditional ? [{ target: s.target, quantity: s.quantity }] : []));
	const once = [...new Map(things.map((t) => [`${t.target.ref.type}|${t.target.ref.id}|${t.quantity.state === 'given' ? t.quantity.value : ''}`, t])).values()];
	const gives = once.slice(0, MOST);
	// A level that is withdrawn is no level here.
	const shown = levels.filter((l) => l.target.state === 'resolved');
	const whose = shown.length === 1 ? shown[0]! : null;
	const friend = whose?.character.state === 'resolved' && giver.state === 'resolved' && whose.character.ref.type === giver.ref.type && whose.character.ref.id === giver.ref.id;
	return {
		gives,
		more: once.length - gives.length + rewards.length - things.length,
		level: whose && (friend || whose.character.state !== 'resolved') ? { level: whose.level, friend } : null
	};
}
/** By the ID of the quest. One that brings nothing is not among them. */
export const allBrings = (rows: QuestRow[]): Record<string, Brings> =>
	Object.fromEntries(rows.map((row) => [row.id, bringsOf(row)] as const).filter(([, b]) => b.gives.length > 0 || b.more > 0 || b.level !== null));
