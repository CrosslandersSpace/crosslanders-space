/** What a plant likes, in a product export. PRIVATE like `source.ts`. */
import { LABEL_GAPS, TAG_ROLES } from '../../src/lib/contracts/web.ts';
import { count, int, key, list, nullable, object, oneOf, optional, type Decoded } from './decode.ts';

const labels = optional(nullable(list(key)));
const happiness = optional(
	nullable(
		list(
			object({
				config_items: count,
				highest: nullable(count),
				likes: list(object({ points: int, tag_refs: list(object({ role: oneOf(TAG_ROLES), tag: nullable(key), reference_state: oneOf(['resolved', ...LABEL_GAPS]) })) }))
			})
		)
	)
);
/** `labels`: all tags of a thing. They stay here, apart from what a plant likes. */
export const plantLikes = { labels, happiness };
export type PlantLikesSource = { labels?: Decoded<typeof labels>; happiness?: Decoded<typeof happiness> };
