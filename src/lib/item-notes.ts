import { mergeRarities, reasonWords, type Sureness } from './claims.ts';
import type { DyeCondition } from './contracts/details.ts';
import type { ClaimState, ItemSystems, Placement } from './contracts/systems.ts';
import type { FactKey, Shown, System } from './item-facts.ts';
import type { Messages } from './messages.ts';

/** One sentence for the block of certainty. `marks`: it is about what the short form of the fact shows. */
export type Say = (key: FactKey, words: string, state?: ClaimState | null, marks?: boolean) => void;
type SayClaim = (key: FactKey, claim: Sureness, marks: boolean, title?: string) => void;
type Of = ItemSystems & Partial<Pick<Shown, 'maxStack' | 'checkedLimit' | 'tradeMarks' | 'sellMenu'>>;

/** All that a part of the page about an item leaves open, in the words that its long form has too. */
export function systemNotes(of: Of, part: System | 'limit' | 'trade', say: Say, claim: SayClaim, m: Messages) {
	const s = m.systems;
	const key: FactKey = part === 'limit' || part === 'trade' ? part : `system-${part}`;
	const severalConditions = (conditions: DyeCondition[]) => {
		if (conditions.length > 1) say(key, m.details.severalConditions);
	};
	const nameState = (state: ClaimState) => claim(key, { state, reasons: [] }, true, s.name);
	/** `shown`: the short form has no more than this. */
	const placed = (own: { state: ClaimState; reasons: Sureness['reasons']; value: Placement[] | null }, shown: boolean) => {
		const values = own.value ?? [];
		const read = values.filter((p) => p.surfaceState === 'read_in_client');
		claim(key, own, shown && read.length === 0);
		for (const p of values) {
			if (p.surfaceState === 'read_in_client') continue;
			const disputed = p.surfaceState === 'disputed' && p.surfaceByTag.length > 0;
			const words = disputed ? s.disputed(p.surfaceByTag.map((x) => s.surface[x]).join(' / ')) : s.surfaceState[p.surfaceState];
			say(key, `${s.surfaceLabel}: ${words}`, p.surfaceState === 'disputed' ? 'conflict' : p.surface ? 'candidate' : 'unknown', shown);
		}
		if (values.some((p) => p.support)) say(key, s.support.basis);
		if (values.some((p, i) => i > 0 || (p.support?.length ?? 0) > 1)) say(key, s.severalValues);
		if (read.length > 0) {
			say(key, s.clientSurface);
			say(key, s.placementOpen(read.some((p) => p.surface === 'ground' && !p.support), read.some((p) => p.tags.length > 0)));
		}
		return read.length > 0;
	};
	switch (part) {
		case 'limit': {
			const checks = of.checkedLimit ?? [];
			const { maxStack } = of;
			if (checks.length === 0) {
				if (maxStack?.state === 'not_given') say(key, m.item.limit(maxStack), 'unknown', true);
				say(key, m.item.limitOpen, 'unknown', true);
			}
			for (const { state, reasons, meaning, seen, partly } of checks) {
				if (state === 'confirmed_source' && meaning && maxStack?.state === 'given') say(key, m.item.limitRead[meaning](maxStack.value), state);
				for (const same of Map.groupBy(seen, (x) => `${x.meaning} ${x.value}`).values()) {
					// The first one of a server takes as long as a tenth of the page, and most things need none.
					const day = new Intl.DateTimeFormat(m.tag, { dateStyle: 'long', timeZone: 'UTC' });
					const days = [...new Set(same.map(({ reported: r }) => day.format(new Date(Date.UTC(r.year, r.month - 1, r.day)))))];
					say(key, m.item.limitSeen(same[0]!, state === 'confirmed_observation', days.join(m.search.between)), state);
				}
				for (const r of reasons) say(key, m.item.limitDiffers[r === 'observed_meaning_differs' && new Set(seen.map((x) => x.meaning)).size === 1 ? 'client' : r], 'conflict', true);
				if (partly) say(key, m.item.limitPartly);
			}
			return;
		}
		case 'trade': {
			const trade = of.tradeMarks ?? [];
			for (const t of trade) claim(key, t.claim, true);
			const giftsRead = trade.every((t) => t.giftMenu !== undefined);
			if (new Set(trade.map((t) => JSON.stringify([t.claim, t.giftMenu]))).size > 1) say(key, m.recorded.tradeDiffers, 'conflict', true);
			say(key, giftsRead ? (of.sellMenu ? m.recorded.saleServerOpen : m.recorded.saleOpen) : m.recorded.tradeOpen);
			return;
		}
		case 'building':
			for (const b of of.building!) {
				nameState(b.nameState);
				if (b.materials) claim(key, b.materials, true);
				if (b.placement) placed(b.placement, false);
			}
			if (of.building!.some((b) => (b.materials?.value?.length ?? 0) > 1)) say(key, s.optionsNote);
			say(key, s.notes.building);
			return;
		case 'placement':
			if (!placed(of.placement!, true) && of.placement!.value) say(key, s.notes.placement);
			if (of.seenOn) claim(key, of.seenOn, false, s.seenOnTitle);
			return;
		case 'footprint': {
			const { value, state, reasons } = of.footprint!;
			claim(key, { state, reasons }, true);
			if (of.seenAs) claim(key, of.seenAs, false, s.seenAsTitle);
			if (!value) return;
			if (value.axisBasis === 'inferred_from_originals') say(key, s.axesInferred, 'candidate', true);
			else if (value.axisBasis === 'read_in_client') say(key, s.axesRead);
			if (value.sizes.length > 1) say(key, s.severalValues);
			say(key, s.notes.footprint);
			say(key, value.shape ? s.footprintRead : s.footprintOpen);
			return;
		}
		case 'mount':
		case 'emote':
			for (const g of of[part]!) {
				nameState(g.nameState);
				if (g.acquisition) claim(key, g.acquisition, false);
				if ('motion' in g && g.motion) {
					say(key, s.motionBasis);
					if (g.motion.music) say(key, s.motionMusic);
				}
				if ('movement' in g && g.movement && g.movement.state !== 'not_applicable') {
					const { state, reasons } = g.movement;
					const why = reasons.length > 0 ? reasonWords({ reasons }, s) : [state === 'not_observed' ? s.notStated : s.state[state]];
					say(key, `${s.movement}: ${[...why, s.movementOpen].join(s.space)}`, state);
				}
			}
			say(key, s.notes[part]);
			return;
		case 'house':
			for (const h of of.house!) claim(key, h, true);
			if (of.house!.some((h) => (h.value?.purchase.length ?? 0) > 1)) say(key, s.optionsNote);
			say(key, s.notes.house);
			return;
		case 'resource': {
			const { resource, merged } = mergeRarities(of.resource!);
			for (const r of resource) {
				claim(key, r.classes, false, s.groups.unknown);
				if (r.season) claim(key, r.season, true, s.season);
				if (r.rarity) claim(key, r.rarity, false, s.rarity);
			}
			if (merged) say(key, s.eachRarity);
			say(key, s.notes.resource);
			return;
		}
		case 'harvestSource':
			for (const h of of.harvestSource!) {
				claim(key, h.tool, true, s.tool);
				for (const { meaning } of h.steps ?? []) if (meaning) say(key, `${s.toolStep[meaning]} ${s.program}`);
			}
			say(key, s.notes.harvestSource);
			return;
		case 'offering': {
			for (const o of of.offering!) {
				const stated = [
					[s.recipients, o.recipients],
					[s.suitability, o.suitability],
					[s.offeringCost, o.cost],
					[s.contribution, o.contribution]
				] as const;
				const silent = stated.filter(([, c]) => c?.state === 'not_observed').map(([title]) => title);
				for (const [title, c] of stated) if (c && c.state !== 'not_observed') claim(key, c, c !== o.cost, title);
				if (silent.length > 0) say(key, s.silent(silent.join(m.search.between)), 'not_observed');
				const amount = o.contribution?.value;
				if (amount && amount.amount !== null && amount.unit !== 'recipient_progression_points') say(key, s.amount(amount.amount), 'unknown', true);
				if (amount?.rewards) say(key, s.rawNote);
				if ((o.cost?.value?.length ?? 0) > 1) say(key, s.optionsNote);
			}
			if (of.offering!.some((o) => o.recipients.value?.kinds.includes('beacon') || o.cost?.value || o.contribution?.value?.rewards)) say(key, s.notes.offering);
			return;
		}
		case 'dye':
			for (const { dyeing, first } of of.dye!) {
				const { value, state, reasons } = dyeing;
				if (!value) say(key, [...(reasons.length > 0 ? reasonWords({ reasons }, s) : [s.state[state]]), m.details.dyeOpen].join(s.space), state, true);
				else {
					claim(key, dyeing, true);
					severalConditions(value.accepts);
					severalConditions(value.accent);
					for (const p of value.parts) severalConditions(p.accepts);
					if (value.parts.length > 0) say(key, m.details.partNote);
				}
				if (first) claim(key, first, false, m.details.first);
			}
			if (of.dye!.some((d) => d.dyeing.value)) say(key, s.notes.dye);
			return;
	}
}
