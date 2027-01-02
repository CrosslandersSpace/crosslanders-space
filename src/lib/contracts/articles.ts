import { isLocale, type Locale } from './locales.ts';
import { ENTITY_TYPES, type EntityRef } from './web.ts';

/*
 * Articles of the editors. They belong to the website and not to a release: a new release changes what they
 * show of the game, never their words. The structure is the same in every language, and the words are kept apart
 * from it. Things of the game are named by their IDs only.
 */

/** What the beginner guide explains, one mechanism of the game each. Any of them can be the first that somebody reads. */
export const GUIDE_SUBJECTS = ['gathering', 'friendship', 'crafting', 'home', 'fashion', 'money', 'wilds', 'together', 'renewal'] as const;
export type GuideSubject = (typeof GUIDE_SUBJECTS)[number];
/** What an article about the world and the story is about. */
export const WORLD_TOPICS = ['overview', 'people', 'places', 'spirits', 'themes'] as const;
export type WorldTopic = (typeof WORLD_TOPICS)[number];

/** What a question is about, in the order of the page. */
export const QUESTION_TOPICS = ['moving', 'storm', 'gathering', 'things', 'people', 'together', 'station', 'screen'] as const;
export type QuestionTopic = (typeof QUESTION_TOPICS)[number];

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
/**
 * What the words of a block can be written from. More than a block can show: `item.prices` is only what buying
 * costs, and a shop has no ID of its own, so it is known by its merchant.
 */
export const SOURCE_FIELDS = {
	...FACT_FIELDS,
	'item.prices': 'item',
	'item.acquisition': 'item',
	'character.shop': 'character',
	'quest.rewards': 'quest',
	'progression.rewards': 'progression'
} as const satisfies Record<string, EntityRef['type']>;
export type SourceField = keyof typeof SOURCE_FIELDS;
export type SourceRef = { about: EntityRef; field: SourceField };
/** A text of the game by its key, in one language. The text itself never is in an article. */
export type TextRef = { key: string; locale: Locale };
/** `seen`: what it was when the words were written: a fingerprint of the fact, or a digest of the text. */
export type Source = { fact: SourceRef; seen: string } | { text: TextRef; seen: string };
/** `given`: there is a value. The others say why there is none, and are never the same as "none". */
export const FACT_STATES = ['given', 'unknown', 'not_read', 'not_given'] as const;
export type FactState = (typeof FACT_STATES)[number];

export type Block = { id: string } & (
	/**
	 * `rests`: what the words were written from, as it was then.
	 * `confirmed` false: an interpretation, or something nobody has a source for. The page says so.
	 */
	| { kind: 'text'; confirmed: boolean; rests: Source[] }
	/** `seen`: the state of the fact when the article was approved. */
	| { kind: 'fact'; fact: FactRef; seen: FactState }
	/** Said by the editors, not by the game. `confirmed`: whether they are sure that the story goes on this way. */
	| { kind: 'quest_connection'; confirmed: boolean; relation: 'narrative_transition'; from: EntityRef; to: EntityRef }
);
/** `step`: how far a reader has to be willing to go. Without one the section gives nothing of the story away. */
export type Section = { id: string; step?: string; blocks: Block[] };

/** Words, and things of the game that are called by their name in the language of the reader. */
export type Inline = string | { term: EntityRef };
export const APPROVALS = ['draft', 'approved', 'withdrawn'] as const;
export type ArticleWords = {
	locale: Locale;
	/** The revision of the article that these words are for. */
	revision: number;
	approval: (typeof APPROVALS)[number];
	/** Who put them into this language, if it was not an editor. Kept with the words, and not said on a page. */
	madeBy?: 'ai';
	/** Whether somebody who speaks the language has read them. */
	readBySpeaker?: boolean;
	title: string;
	/** Of the sections, by their ID. */
	titles: Record<string, string>;
	/** Of the blocks of text, by their ID. */
	texts: Record<string, Inline[]>;
	/** Of the steps, by their ID. Everybody sees them, so they must not give anything away. */
	steps?: Record<string, string>;
};
/** The articles are written and approved in this language. The others are translations. */
export const ORIGINAL: Locale = 'ja';

type Content = {
	id: string;
	revision: number;
	/** Shown first, and alone where the article is only announced. */
	summary: Extract<Block, { kind: 'text' }>;
	sections: Section[];
	words: ArticleWords[];
};
export type GuideArticle = Content & { view: 'G01'; subject: GuideSubject };
export type WorldArticle = Content & {
	view: 'G14';
	topic: WorldTopic;
	/** IDs in order. A reader who chooses one gets the ones before it too. How many there are is up to the article. */
	steps: string[];
};
/** A question that this site answers itself: the title asks, the summary answers, and sections say more. No words of a player are ever in it. */
export type QuestionArticle = Content & {
	view: 'C01';
	topic: QuestionTopic;
	/** Where a reader can look the answer up in the game's own data. At least one. */
	sources: EntityRef[];
	/** What the question is about, for the screens of these things and for the search by their names: at most `MOST_ABOUT`. A source is not always one of them. */
	about?: EntityRef[];
};
export const MOST_ABOUT = 5;
export type Article = GuideArticle | WorldArticle | QuestionArticle;

export const ID = /^[a-z][a-z0-9-]{0,63}$/;
const ENTITY_ID = /^[1-9][0-9]{0,15}$/;
const DIGEST = /^[0-9a-f]{64}$/;
const isRef = (ref: EntityRef) => ENTITY_TYPES.includes(ref.type) && ENTITY_ID.test(ref.id);
/** As it stands in an address. null: it cannot be one. */
export function readRef(text: string): EntityRef | null {
	const [type, id, ...rest] = text.split(':');
	const ref = { type, id } as EntityRef;
	return rest.length === 0 && id !== undefined && isRef(ref) ? ref : null;
}

/** What is wrong with an article, in codes. One with a problem is not shown at all. */
export function problemsOf(article: Article): string[] {
	const problems = new Set<string>();
	const blocks: Block[] = [article.summary, ...article.sections.flatMap((s) => s.blocks)];
	const ids = [article.id, ...article.sections.map((s) => s.id), ...blocks.map((b) => b.id), ...(article.view === 'G14' ? article.steps : [])];
	if (ids.some((id) => !ID.test(id))) problems.add('invalid_id');
	if (new Set(ids).size < ids.length) problems.add('id_used_twice');
	const placed =
		article.view === 'G01' ? GUIDE_SUBJECTS.includes(article.subject)
		: article.view === 'G14' ? WORLD_TOPICS.includes(article.topic)
		: article.view === 'C01' && QUESTION_TOPICS.includes(article.topic);
	if (!placed) problems.add('unknown_place');
	if (article.view === 'C01') {
		if (!article.sources?.length) problems.add('no_source');
		else if (!article.sources.every(isRef)) problems.add('invalid_source');
		const about = article.about ?? [];
		if (about.length > MOST_ABOUT || !about.every(isRef) || new Set(about.map((r) => `${r.type}:${r.id}`)).size < about.length) problems.add('invalid_about');
	}
	const steps = article.view === 'G14' ? article.steps : [];
	const used = article.sections.flatMap((s) => (s.step === undefined ? [] : [s.step]));
	// Never shown, or shown to everybody: both would be found too late.
	if (used.some((s) => !steps.includes(s))) problems.add('unknown_step');
	if (steps.some((s) => !used.includes(s))) problems.add('step_without_section');
	if (article.summary.kind !== 'text') problems.add('summary_is_no_text');

	const isFact = ({ about, field }: SourceRef, fields: Record<string, EntityRef['type']>) =>
		isRef(about) && Object.hasOwn(fields, field) && fields[field] === about.type;
	const isText = ({ key, locale }: TextRef) => typeof key === 'string' && key.trim() !== '' && isLocale(locale);
	for (const b of blocks) {
		if (b.kind !== 'fact' && typeof b.confirmed !== 'boolean') problems.add('not_said_whether_confirmed');
		if (b.kind === 'text') {
			if (!b.rests.every((r) => 'text' in r || isFact(r.fact, SOURCE_FIELDS))) problems.add('invalid_fact');
			// A digest and nothing else: here somebody could put the words of the game themselves.
			if (!b.rests.every((r) => !('text' in r) || (isText(r.text) && DIGEST.test(r.seen) && Object.keys(r).length === 2))) problems.add('invalid_text_source');
		} else if (b.kind === 'fact') {
			if (!isFact(b.fact, FACT_FIELDS) || !FACT_STATES.includes(b.seen)) problems.add('invalid_fact');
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
		const said = [w.title, ...article.sections.map((s) => w.titles[s.id]), ...steps.map((s) => w.steps?.[s])];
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
export type Published<A extends Article> = A & {
	/** Languages with a translation that is not one of this revision. */
	outdated: Locale[];
};
export type PublishedArticle = Published<Article>;
/** null: the original of this revision is not approved. Nothing of the article may leave the server then. */
export function publishedOf<A extends Article>(article: A): Published<A> | null {
	const words = article.words.filter((w) => w.approval === 'approved' && w.revision === article.revision);
	if (!words.some((w) => w.locale === ORIGINAL)) return null;
	const outdated = article.words.filter((w) => w.approval === 'approved' && w.revision < article.revision).map((w) => w.locale);
	return Object.assign({}, article, { words, outdated });
}
