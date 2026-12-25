import type { Locale } from './locales.ts';
import { viewById, type ViewId } from './views.ts';
import type { EntityRef, EntityType, Target } from './web.ts';

/** Types with a page of their own. The others are shown inside a related page. */
const DETAIL_VIEW: Partial<Record<EntityType, ViewId>> = {
	item: 'I02V',
	quest: 'G03',
	character: 'G05'
};

export function entityPath(ref: EntityRef, locale: Locale): string | null {
	const view = DETAIL_VIEW[ref.type];
	return view ? `/${locale}/${viewById(view).path}/${ref.id}` : null;
}

/** A link exists only for a resolved target with a public name. Everything else is unknown. */
export function targetDisplay(
	target: Target,
	locale: Locale,
	nameOf: (ref: EntityRef) => string | null
): { known: true; name: string; href: string | null } | { known: false } {
	if (target.state !== 'resolved') return { known: false };
	const name = nameOf(target.ref);
	return name === null ? { known: false } : { known: true, name, href: entityPath(target.ref, locale) };
}
