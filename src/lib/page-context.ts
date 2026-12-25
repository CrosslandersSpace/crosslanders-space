import { entityPath } from './contracts/links.ts';
import type { Locale } from './contracts/locales.ts';
import type {
	EntityRef,
	LabelGap,
	LabelRef,
	Objective,
	TextField,
	TextRow,
	WebQuest
} from './contracts/web.ts';
import { fillTemplate, type Hint, type Word } from './hints.ts';
import type { Messages } from './messages.ts';
import type { PageTexts, PageText } from './server/read-model/read.ts';

export type PageContext = {
	locale: Locale;
	m: Messages;
	textOf: (ref: EntityRef, field: TextField, part?: TextRow['part']) => PageText | null;
	nameOf: (ref: EntityRef) => string | null;
	/** null: a type without a page of its own. */
	pathOf: (ref: EntityRef) => string | null;
	labelOf: (label: LabelRef) => Word | { gap: LabelGap['state'] };
	/** null: the export gives no hint that can be shown. */
	hintOf: (quest: WebQuest, objective: Objective) => Hint | null;
};

export function pageContext(locale: Locale, m: Messages, { texts, templates, labels, errands }: PageTexts): PageContext {
	const keyOf = (ref: EntityRef, field: TextField, part: TextRow['part']) =>
		`${ref.type}|${ref.id}|${field}|${part?.kind}|${part?.position}`;
	const byKey = new Map(texts.map((t) => [keyOf(t.ref, t.field, t.part), t]));
	const textOf: PageContext['textOf'] = (ref, field, part = null) =>
		byKey.get(keyOf(ref, field, part)) ?? null;
	const labelOf: PageContext['labelOf'] = (l) =>
		l.state === 'resolved'
			? (labels.find((row) => row.label === l.label) ?? { gap: 'no_text' })
			: { gap: l.state };
	const hintOf: PageContext['hintOf'] = (quest, { position, hintArgs }) => {
		const finished = textOf(quest, 'hint', { kind: 'objective', position });
		const template = templates.find(
			(t) => t.ref.id === quest.id && t.part?.kind === 'objective' && t.part.position === position
		);
		// A finished hint in the reader's language, or failing that whichever language exists.
		if (finished && (!finished.fallback || !template))
			return { complete: true, parts: [{ text: finished.text, fallback: finished.fallback, inferred: false }] };
		if (!template) return null;
		return fillTemplate(template.segments, hintArgs, template.fallback, (arg) => {
			if ('ref' in arg) return textOf(arg.ref, 'name');
			const label = labelOf({ state: 'resolved', label: arg.label });
			return 'text' in label ? label : null;
		});
	};
	return {
		locale,
		m,
		textOf,
		nameOf: (ref) => textOf(ref, 'name')?.text ?? null,
		pathOf: (ref) => entityPath(ref, locale, ref.type === 'quest' && errands.includes(ref.id)),
		labelOf,
		hintOf
	};
}
