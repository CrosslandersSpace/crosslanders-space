import type { Gathering } from '../../src/lib/contracts/web.ts';

/**
 * What a player does for things of one kind. Here are only the kinds of which a task or a lesson of the game says it in its
 * own words, for the kind itself or for what it comes from ("Catch a Fish", "Dig Up", "Harvest Fruit or Nuts from Trees").
 * `tier`: the task says it only of things of that tier. The names of the tables of rewards are no proof of it.
 */
const KINDS: Record<string, { does: Gathering; tier?: string }> = {
	fish: { does: 'fish' },
	critter: { does: 'catch' },
	root: { does: 'dig' },
	ore: { does: 'mine', tier: 'tier1' },
	fiber: { does: 'bramble', tier: 'tier1' },
	wool: { does: 'shear', tier: 'tier1' },
	clay: { does: 'scrub' },
	wood: { does: 'chop' },
	fruit: { does: 'tree' },
	nut: { does: 'tree' },
	flower: { does: 'pick' },
	mushroom: { does: 'gather' }
};

type Raw = { classification: { kind: string; tag: string }[]; acquisition: { method: string }[] };

/** Of a thing that no table of rewards has it is not said: then nothing in the files gives it to one who does that. */
export function gatheringOf({ classification, acquisition }: Raw): Gathering | undefined {
	if (!acquisition.some((a) => a.method === 'reward_table')) return undefined;
	const tags = (kind: string) => classification.filter((c) => c.kind === kind).map((c) => c.tag);
	const [family, ...others] = tags('resource_family');
	if (family === undefined || others.length > 0 || !Object.hasOwn(KINDS, family)) return undefined;
	const { does, tier } = KINDS[family]!;
	return tier === undefined || tags('tier').includes(tier) ? does : undefined;
}
