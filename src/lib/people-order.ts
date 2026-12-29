import type { EntityRef } from './contracts/web.ts';
import type { PageContext } from './page-context.ts';

/** Those with a picture first, then by name. */
export const byPortrait = (portraits: Record<string, unknown>, page: PageContext) => (a: EntityRef, b: EntityRef) =>
	Number(!portraits[a.id]) - Number(!portraits[b.id]) || (page.nameOf(a) ?? '').localeCompare(page.nameOf(b) ?? '', page.locale);
