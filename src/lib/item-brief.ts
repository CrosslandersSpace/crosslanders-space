import { factTitle, holdersOf, type Fact, type FactKey, type Offer } from './item-facts.ts';
import type { Messages } from './messages.ts';

/** Which facts of an item come first, on its page and on its card on the front page. */
const startsWith = (...starts: string[]) => (f: Fact) => starts.some((s) => f.key.startsWith(s));
export const isWay = startsWith('opened-by', 'way-', 'more-sources', 'system-house');
export const isUse = startsWith('use-', 'system-building', 'system-offering', 'system-harvestSource');

export const isKnown = (offer: Offer) => offer.via.state === 'resolved' || holdersOf(offer).length > 0 || offer.level !== null || !!offer.costs?.length;
/** What is not known of a way is behind its mark. If nothing else is known of one, that stands there once. */
export const shownOf = ({ short, mark }: Fact) => {
	const any = short.some((p) => p.kind === 'offer' && isKnown(p.offer));
	return short.filter((p, i) => p.kind !== 'offer' || isKnown(p.offer) || (any ? !mark : i === 0));
};
export const briefTitle = (key: FactKey, m: Messages) => (key === 'way-none' ? m.acquisition : factTitle(key, m));
