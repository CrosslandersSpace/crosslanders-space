import type { Locale } from './locales.ts';
import { ENTITY_TYPES, type EntityRef } from './web.ts';

/*
 * Articles of the editors. They belong to the website and not to a release: a new release changes what they
 * show of the game, never their words. The structure is the same in every language, and the words are kept apart
 * from it. Things of the game are named by their IDs only.
 */

/** The parts of the beginner guide, in the order that is decided for it. The names are those of the articles. */
export const GUIDE_PLACES = ['first_house', 'practice', 'arrival', 'village', 'wilderness', 'station', 'ways_to_play'] as const;
export type GuidePlace = (typeof GUIDE_PLACES)[number];

/** What an article can show of a record. The value always comes from the release that the page is made from. */
export const FACT_FIELDS = {
	'quest.giver': 'quest',
	'quest.accept_condition': 'quest',
	'quest.completion_requires': 'quest',
	'quest.objectives': 'quest',
	'recipe.materials': 'recipe'
} as const satisfies Record<string, EntityRef['type']>;
export type FactField = keyof typeof FACT_FIELDS;
export type FactRef = { about: EntityRef; field: FactField };
/** `given`: there is a value. The others say why there is none, and are never the same as "none". */
export const FACT_STATES = ['given', 'unknown', 'not_read', 'not_given'] as const;
export type FactState = (typeof FACT_STATES)[number];

export type Block = { id: string } & (
	/** `rests`: facts that the words were written from, as they were then (`fingerprintOf`). */
	| { kind: 'text'; rests: { fact: FactRef; seen: string }[] }
	/** `seen`: the state of the fact when the article was approved. */
	| { kind: 'fact'; fact: FactRef; seen: FactState }
	/** Said by the editors, not by the game. */
	| { kind: 'quest_connection'; relation: 'narrative_transition'; from: EntityRef; to: EntityRef }
);
export type Section = { id: string; blocks: Block[] };

/** Words, and things of the game that are called by their name in the language of the reader. */
export type Inline = string | { term: EntityRef };
export const APPROVALS = ['draft', 'approved', 'withdrawn'] as const;
export type ArticleWords = {
	locale: Locale;
	/** The revision of the article that these words are for. */
	revision: number;
	approval: (typeof APPROVALS)[number];
	title: string;
	/** Of the sections, by their ID. */
	titles: Record<string, string>;
	/** Of the blocks of text, by their ID. */
	texts: Record<string, Inline[]>;
};
/** The articles are written and approved in this language. The others are translations. */
export const ORIGINAL: Locale = 'ja';

export type Article = {
	id: string;
	view: 'G01';
	place: GuidePlace;
	revision: number;
	/** Shown first, and alone where the article is only announced. */
	summary: Extract<Block, { kind: 'text' }>;
	sections: Section[];
	words: ArticleWords[];
};

const ID = /^[a-z][a-z0-9-]{0,63}$/;
const ENTITY_ID = /^[1-9][0-9]{0,15}$/;
const isRef = (ref: EntityRef) => ENTITY_TYPES.includes(ref.type) && ENTITY_ID.test(ref.id);

/** What is wrong with an article, in codes. One with a problem is not shown at all. */
export function problemsOf(article: Article): string[] {
	const problems = new Set<string>();
	const blocks: Block[] = [article.summary, ...article.sections.flatMap((s) => s.blocks)];
	const ids = [article.id, ...article.sections.map((s) => s.id), ...blocks.map((b) => b.id)];
	if (ids.some((id) => !ID.test(id))) problems.add('invalid_id');
	if (new Set(ids).size < ids.length) problems.add('id_used_twice');
	if (!GUIDE_PLACES.includes(article.place)) problems.add('unknown_place');
	if (article.summary.kind !== 'text') problems.add('summary_is_no_text');

	const isFact = ({ about, field }: FactRef) => isRef(about) && Object.hasOwn(FACT_FIELDS, field) && FACT_FIELDS[field] === about.type;
	for (const b of blocks) {
		if (b.kind === 'text') {
			if (!b.rests.every((r) => isFact(r.fact))) problems.add('invalid_fact');
		} else if (b.kind === 'fact') {
			if (!isFact(b.fact) || !FACT_STATES.includes(b.seen)) problems.add('invalid_fact');
		} else if (b.kind === 'quest_connection') {
			const ends = [b.from, b.to];
			// Another kind would be a statement about the game, which only a release makes.
			if (b.relation !== 'narrative_transition' || !ends.every((r) => isRef(r) && r.type === 'quest')) problems.add('invalid_connection');
		} else problems.add('unknown_block');
	}

	const texts = blocks.filter((b) => b.kind === 'text').map((b) => b.id);
	if (new Set(article.words.map((w) => w.locale)).size < article.words.length) problems.add('language_used_twice');
	// Words for an older revision can belong to another structure.
	for (const w of article.words.filter((w) => w.revision === article.revision && w.approval === 'approved')) {
		const said = [w.title, ...article.sections.map((s) => w.titles[s.id])];
		if (said.some((t) => !t?.trim()) || texts.some((id) => !w.texts[id]?.length)) problems.add('words_missing');
		if (Object.keys(w.texts).some((id) => !texts.includes(id))) problems.add('words_without_block');
		const parts = Object.values(w.texts).flat();
		if (parts.some((p) => typeof p !== 'string' && !isRef(p.term))) problems.add('invalid_term');
		// What the editors type for a term is an ID by the time an article is stored.
		if ([...said, ...parts].some((p) => typeof p === 'string' && p.includes('[['))) problems.add('term_without_id');
	}
	return [...problems];
}

/** An article as readers may get it: approved words only. */
export type PublishedArticle = Article & {
	/** Languages with a translation that is not one of this revision. */
	outdated: Locale[];
};
/** null: the original of this revision is not approved. Nothing of the article may leave the server then. */
export function publishedOf(article: Article): PublishedArticle | null {
	const words = article.words.filter((w) => w.approval === 'approved' && w.revision === article.revision);
	if (!words.some((w) => w.locale === ORIGINAL)) return null;
	const outdated = article.words.filter((w) => w.approval === 'approved' && w.revision < article.revision).map((w) => w.locale);
	return { ...article, words, outdated };
}
