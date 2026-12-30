import { withBack } from './back.ts';
import { collectionPath, entityPath, placePath } from './contracts/links.ts';
import { hasNameGap, withoutGap } from './contracts/name-gap.ts';
import { INPUTS, messageField } from './contracts/guidance.ts';
import type { Locale } from './contracts/locales.ts';
import type {
	HintArg,
	EntityRef,
	LabelGap,
	LabelRef,
	Objective,
	TextField,
	TextRow,
	WebQuest
} from './contracts/web.ts';
import { comesFirst, fillTemplate, spoken, type Hint, type Word } from './hints.ts';
import type { Messages } from './messages.ts';
import { beginning } from './beginning.ts';
import type { PageTexts, PageText } from './server/read-model/read.ts';

export type PageContext = {
	locale: Locale;
	m: Messages;
	/** The list that links from this page lead back to; empty: it is not limited in any way. */
	back: string;
	textOf: (ref: EntityRef, field: TextField, part?: TextRow['part']) => PageText | null;
	/**
	 * A name with the language it is in. A recipe has none of its own and is called by its product, an
	 * announcement by its title, and a tutorial by the beginning of its first text and its number. What has no name in any language is called so,
	 * with its number: it is public all the same. A name that is withdrawn is said to be not shown. null: it has a name that is not for readers.
	 */
	wordOf: (ref: EntityRef) => Word | null;
	/** null: it has no name in any language, or none for readers. */
	nameOf: (ref: EntityRef) => string | null;
	/** The same for a sentence of ours, where it says its language itself. */
	spokenOf: (ref: EntityRef) => string | null;
	/** null: a type without a page of its own. A progression leads to the page that shows it, and in their list a collection to the other. */
	pathOf: (ref: EntityRef) => string | null;
	/** What the game calls a kind of quest; null: it says nothing, so the interface needs its own word. */
	kindOf: (kind: WebQuest['questKind']) => Word | null;
	labelOf: (label: LabelRef) => Word | { gap: LabelGap['state'] };
	/** null: the export gives no hint that can be shown. */
	hintOf: (quest: EntityRef, objective: Pick<Objective, 'position' | 'hintArgs'>) => Hint | null;
	/** A text of an entity with gaps that nobody can fill here. It is never plain text. */
	templateOf: (ref: EntityRef, field: TextField, part?: TextRow['part'], args?: HintArg[] | null) => Hint | null;
};

export function pageContext(
	locale: Locale,
	m: Messages,
	{ texts, templates, labels, kinds, errands, products, places, withheld, notShown, collections = [] }: PageTexts,
	back = '',
	/** On the page of a quest: the way back that the links to other quests take along. */
	onward = ''
): PageContext {
	const keyOf = (ref: EntityRef, field: TextField, part: TextRow['part']) =>
		`${ref.type}|${ref.id}|${field}|${part?.kind}|${part?.position}`;
	const byKey = new Map(texts.map((t) => [keyOf(t.ref, t.field, t.part), t]));
	const textOf: PageContext['textOf'] = (ref, field, part = null) =>
		byKey.get(keyOf(ref, field, part)) ?? null;
	const nameless: Word = { text: m.nameless, fallback: null, ours: true, nameless: true };
	const unshown: Word = { text: m.notShown.name, fallback: null, ours: true, nameless: true };
	/** Its first text, whatever input that is for. A gap in it stays one. */
	const tutorialWord = (ref: EntityRef): Word => {
		const isMessage = ({ ref: of, part }: { ref: EntityRef; part: TextRow['part'] }) => of.type === ref.type && of.id === ref.id && part?.kind === 'message';
		const positions = [...texts, ...templates].filter(isMessage).map((t) => t.part!.position);
		const part = { kind: 'message' as const, position: Math.min(...positions) };
		for (const field of positions.length > 0 ? INPUTS.map(messageField) : []) {
			const text = textOf(ref, field, part);
			const template = templates.find((t) => keyOf(t.ref, t.field, t.part) === keyOf(ref, field, part));
			const shown = text && (!template || comesFirst(text, template, locale)) ? { segments: [text.text], fallback: text.fallback } : template;
			if (!shown) continue;
			const words = shown.segments.map((s) => (typeof s === 'string' ? s : `[${m.systems.gap}]`)).join('');
			const name = beginning(words, shown.fallback ?? locale);
			return { text: m.guidance.tutorialNamed(name, ref.id), fallback: shown.fallback, name };
		}
		return { text: m.guidance.tutorial(ref.id), fallback: null, ours: true };
	};
	const wordOf: PageContext['wordOf'] = (ref) => {
		const own = textOf(ref, 'name');
		if (own) return hasNameGap(own.text) ? { ...own, text: withoutGap(own.text), gap: true } : own;
		if (ref.type === 'announcement')
			return textOf(ref, 'title') ?? (notShown.names.includes(ref.id) ? unshown : null) ?? { text: m.guidance.announcement(ref.id), fallback: null, ours: true };
		if (ref.type === 'tutorial') return tutorialWord(ref);
		if (withheld.includes(ref.id)) return null;
		if (notShown.names.includes(ref.id)) return unshown;
		if (ref.type !== 'recipe') return nameless;
		const product = products.find((p) => p.recipe === ref.id);
		const word = product && textOf(product.output, 'name');
		if (!word && product && withheld.includes(product.output.id)) return null;
		if (!word && product && notShown.names.includes(product.output.id)) return unshown;
		return word ? { text: m.recipeOf(word.text), fallback: word.fallback, name: word.text } : nameless;
	};
	const labelOf: PageContext['labelOf'] = (l) => {
		if (!('label' in l)) return { gap: l.state };
		if (l.state === 'no_text') return { text: m.namelessLabel, fallback: null, ours: true, nameless: true };
		return labels.find((row) => row.label === l.label) ?? { gap: 'no_text' };
	};
	const wordOfArg = (arg: Extract<HintArg, { state: 'resolved' }>): Word | null => {
		// Only the number: nothing says what its unit is, or that it has none.
		if ('value' in arg) return { text: String(arg.value), fallback: null };
		if ('ref' in arg) return textOf(arg.ref, 'name');
		const label = labelOf({ state: 'resolved', label: arg.label });
		return 'text' in label ? label : null;
	};
	const hintOf: PageContext['hintOf'] = (quest, { position, hintArgs }) => {
		const finished = textOf(quest, 'hint', { kind: 'objective', position });
		const template = templates.find(
			(t) => t.ref.id === quest.id && t.part?.kind === 'objective' && t.part.position === position
		);
		// Whichever is in the better language, and the finished one if both are in the same.
		if (finished && (!template || comesFirst(finished, template, locale)))
			return { complete: true, parts: [{ text: finished.text, fallback: finished.fallback, inferred: false }] };
		if (!template) return null;
		return fillTemplate(template.segments, hintArgs, template.fallback, wordOfArg);
	};
	const templateOf: PageContext['templateOf'] = (ref, field, part = null, args = null) => {
		const wanted = keyOf(ref, field, part);
		const found = templates.find((t) => keyOf(t.ref, t.field, t.part) === wanted);
		return found ? fillTemplate(found.segments, args, found.fallback, wordOfArg) : null;
	};
	return {
		locale,
		m,
		back,
		textOf,
		wordOf,
		nameOf: (ref) => {
			const word = wordOf(ref);
			return word && !word.nameless ? word.text : null;
		},
		spokenOf: (ref) => {
			const word = wordOf(ref);
			return word && !word.nameless ? spoken(word) : null;
		},
		pathOf: (ref) => {
			const place = ref.type === 'progression' && places.find((p) => p.progression === ref.id);
			if (place) return placePath(place, locale);
			const list = ref.type === 'collection' && collections.find((c) => c.id === ref.id);
			if (list) return collectionPath(list, ref.id, locale);
			const path = entityPath(ref, locale, ref.type === 'quest' && errands.includes(ref.id));
			return path && withBack(path, ref.type === 'quest' ? back || onward : back);
		},
		kindOf: (kind) => kinds.find((k) => k.questKind === kind) ?? null,
		labelOf,
		hintOf,
		templateOf
	};
}
