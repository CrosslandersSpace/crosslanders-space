import { ORIGINAL, type Article, type Block, type FactField, type PublishedArticle, type Section, type SourceRef, type TextRef } from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { EntityRef, Target } from '../../contracts/web.ts';
import { entityKey } from '../read-model/lists.ts';
import type { PageSource } from '../read-model/source.ts';
import { mentionsIn } from '../read-model/texts.ts';
import { differenceOf, factKey, factOf, fingerprintOf, sourceFactOf, type Difference, type Fact, type GameTexts } from './facts.ts';

export type ShownBlock = { id: string } & (
	| { kind: 'text'; confirmed: boolean; parts: (string | { target: Target })[] }
	| { kind: 'fact'; about: Target; field: FactField; fact: Fact }
	| { kind: 'quest_connection'; confirmed: boolean; from: Target; to: Target }
	/** What it says no longer holds for sure, or is not in this release. Nothing of it is on the page. */
	| { kind: 'in_review'; because: 'changed' | 'gone' }
);
/** `outdated`: there is a translation, but of an older revision. `missing`: there is none that is approved. */
export type TranslationState = 'original' | 'translated' | 'outdated' | 'missing';
export type ShownArticle = {
	id: string;
	/** The language of the words. */
	lang: Locale;
	translation: TranslationState;
	revision: number;
	title: string;
	summary: ShownBlock;
	/** null: not on this page. */
	sections: { id: string; title: string; blocks: ShownBlock[] }[] | null;
};
/** The shops of the merchants that are asked about, by merchant. */
async function shopsOf(source: PageSource, facts: SourceRef[]) {
	const merchants = new Map(facts.filter((f) => f.field === 'character.shop').map((f) => [entityKey(f.about), f.about]));
	const found = [...merchants].map(async ([key, ref]) => {
		const detail = await source.detail(ref, { list: null, page: 1, size: 1 });
		const positions = (detail?.shops ?? []).filter((s) => s.own).map((s) => s.position);
		return [key, positions.length > 0 ? await source.shops(positions) : []] as const;
	});
	return new Map(await Promise.all(found));
}
const factsIn = (block: Block): SourceRef[] =>
	block.kind === 'text' ? block.rests.flatMap((r) => ('fact' in r ? [r.fact] : [])) : block.kind === 'fact' ? [block.fact] : [];

/** What the blocks name, as far as this release has it. */
async function recordsOf(source: PageSource, blocks: Block[], terms: EntityRef[]) {
	const facts = blocks.flatMap(factsIn);
	const unique = (refs: EntityRef[]) => [...new Map(refs.map((r) => [entityKey(r), r])).values()];
	const records = new Map((await source.entities(unique(facts.map((f) => f.about)))).map((e) => [entityKey(e), e]));
	const named = unique([...terms, ...blocks.flatMap((b) => (b.kind === 'quest_connection' ? [b.from, b.to] : []))]);
	// `facts` would leave out what there is nothing to know about.
	const known = new Set([...records.keys(), ...(await source.resultFacts(named)).map((f) => entityKey(f.ref))]);
	const withdrawn = new Set<string>();
	for (const ref of named) if (!known.has(entityKey(ref)) && (await source.notShown(ref))) withdrawn.add(entityKey(ref));
	const shops = await shopsOf(source, facts);
	const values = new Map(
		facts.flatMap((f) => {
			const record = records.get(entityKey(f.about));
			return record ? [[factKey(f), sourceFactOf(record, f.field, shops.get(entityKey(f.about)) ?? [])] as const] : [];
		})
	);
	const { labels } = mentionsIn(blocks.flatMap((b) => (b.kind === 'text' ? factsIn(b).map((f) => values.get(factKey(f))) : [])), []);
	const english = labels.length > 0 ? (await source.words({ own: [], named: [], labels, kinds: [] }, 'en')).labels : [];
	const labelWords = new Map(english.flatMap((l) => (l.fallback === null ? [[l.label, l.text] as const] : [])));
	return {
		/** What a block shows. */
		factOf: (f: { about: EntityRef; field: FactField }): Fact | undefined => {
			const record = records.get(entityKey(f.about));
			return record && factOf(record, f.field);
		},
		/** undefined: there is no such record. null: it cannot be compared. */
		seenNow: (f: SourceRef) => {
			const fact = values.get(factKey(f));
			return fact && fingerprintOf(fact, labelWords);
		},
		/** undefined: there is no such record. */
		differenceOf: (f: SourceRef, seen: string): Difference | undefined => {
			const fact = values.get(factKey(f));
			return fact && differenceOf(seen, fact, labelWords);
		},
		targetOf: (ref: EntityRef): Target =>
			known.has(entityKey(ref)) ? { state: 'resolved', ref } : { state: withdrawn.has(entityKey(ref)) ? 'not_shown' : 'unresolved' }
	};
}
type Records = Awaited<ReturnType<typeof recordsOf>>;

/** Why a block may not say what it said when it was approved. null: nothing speaks against it. */
function objectionTo(block: Block, { factOf, targetOf, differenceOf }: Records): 'changed' | 'gone' | null {
	if (block.kind === 'fact') {
		const fact = factOf(block.fact);
		return !fact ? 'gone' : fact.state === block.seen ? null : 'changed';
	}
	if (block.kind === 'quest_connection')
		return [block.from, block.to].every((ref) => targetOf(ref).state === 'resolved') ? null : 'gone';
	// Of the texts of the game this release has no keys: whether they changed is for the editors to look up.
	// What a release says besides is no reason either.
	const facts = block.rests.flatMap((r) => ('fact' in r ? [differenceOf(r.fact, r.seen)] : []));
	if (facts.includes(undefined)) return 'gone';
	return facts.every((d) => d!.changed.length === 0) ? null : 'changed';
}

/** Things of the game that an article names beside its blocks. */
export const targetsOf = async (source: PageSource, refs: EntityRef[]) => (await recordsOf(source, [], refs)).targetOf;

/** `sections`: the ones for this page. What is not among them is not even looked up. null: the article is only announced. */
export async function showArticles(
	source: PageSource,
	chosen: { article: PublishedArticle; sections: Section[] | null }[],
	locale: Locale
): Promise<ShownArticle[]> {
	const all = chosen.map(({ article, sections }) => ({
		article,
		sections,
		// Every published article has its original.
		words: [locale, 'en', ORIGINAL].flatMap((l) => article.words.find((w) => w.locale === l) ?? [])[0]!,
		blocks: [article.summary, ...(sections ?? []).flatMap((s) => s.blocks)]
	}));
	const terms = all.flatMap(({ words, blocks }) =>
		blocks.flatMap((b) => (b.kind === 'text' ? words.texts[b.id]! : []).flatMap((p) => (typeof p === 'string' ? [] : [p.term])))
	);
	const records = await recordsOf(source, all.flatMap((a) => a.blocks), terms);
	return all.map(({ article, sections, words }) => {
		const show = (block: Block): ShownBlock => {
			const { id } = block;
			const because = objectionTo(block, records);
			if (because) return { id, kind: 'in_review', because };
			if (block.kind === 'fact')
				return { id, kind: 'fact', about: records.targetOf(block.fact.about), field: block.fact.field, fact: records.factOf(block.fact)! };
			const { confirmed } = block;
			if (block.kind === 'quest_connection')
				return { id, kind: 'quest_connection', confirmed, from: records.targetOf(block.from), to: records.targetOf(block.to) };
			const parts = words.texts[id]!.map((p) => (typeof p === 'string' ? p : { target: records.targetOf(p.term) }));
			return { id, kind: 'text', confirmed, parts };
		};
		return {
			id: article.id,
			lang: words.locale,
			translation: translationOf(article, words.locale, locale),
			revision: article.revision,
			title: words.title,
			summary: show(article.summary),
			sections: sections && sections.map((s) => ({ id: s.id, title: words.titles[s.id]!, blocks: s.blocks.map(show) }))
		};
	});
}

const translationOf = ({ outdated }: PublishedArticle, shown: Locale, wanted: Locale): TranslationState =>
	shown !== wanted ? (outdated.includes(wanted) ? 'outdated' : 'missing') : shown === ORIGINAL ? 'original' : 'translated';

/** What these are now, as an article has to say it in `seen`. null: there is none, or it cannot be compared. */
export async function seenIn(source: PageSource, texts: GameTexts, rests: ({ fact: SourceRef } | { text: TextRef })[]): Promise<(string | null)[]> {
	const all: Block = { id: 'all', kind: 'text', confirmed: true, rests: rests.map((r) => ({ ...r, seen: '' })) };
	const { seenNow } = await recordsOf(source, [all], []);
	return Promise.all(rests.map(async (r) => ('text' in r ? texts(r.text) : (seenNow(r.fact) ?? null))));
}

/**
 * For the editors: the blocks that a release takes off the pages, those written from a text of the game that is
 * another one or withheld now, those in which a thing has lost its name, and those of whose facts it says more than
 * then (`new_information`), which stay as they are. `sources`: what is different, with the number in `rests`, from 1.
 */
export type ToReview = {
	article: string;
	block: string;
	because: 'changed' | 'gone' | 'text_changed' | 'text_gone' | 'name_gone' | 'new_information';
	sources?: ({ source: number } & Difference)[];
};
export async function blocksToReview(articles: Article[], source: PageSource, texts: GameTexts): Promise<ToReview[]> {
	const all = articles.flatMap((a) =>
		[a.summary, ...a.sections.flatMap((s) => s.blocks)].map((block) => ({
			article: a.id,
			block,
			terms: a.words
				.filter((w) => w.revision === a.revision)
				.flatMap((w) => w.texts[block.id] ?? [])
				.flatMap((p) => (typeof p === 'string' ? [] : [p.term]))
		}))
	);
	const records = await recordsOf(source, all.map((a) => a.block), all.flatMap((a) => a.terms));
	const found = all.map(async ({ article, block, terms }) => {
		const rests = block.kind === 'text' ? block.rests : [];
		const now = await Promise.all(
			rests.map(async (r): Promise<Difference & { text?: 'text_changed' | 'text_gone' }> => {
				if (!('text' in r)) return records.differenceOf(r.fact, r.seen) ?? { changed: ['record'], added: [] };
				const digest = await texts(r.text);
				if (digest === r.seen) return { changed: [], added: [] };
				return { changed: ['text'], added: [], text: digest === null ? 'text_gone' : 'text_changed' };
			})
		);
		const sources = now.flatMap(({ changed, added }, i) => (changed.length + added.length > 0 ? [{ source: i + 1, changed, added }] : []));
		const inTexts = now.flatMap((d) => d.text ?? []);
		const because: ToReview['because'] | null =
			objectionTo(block, records) ??
			(inTexts.includes('text_gone') ? 'text_gone' : inTexts[0]) ??
			(terms.some((t) => records.targetOf(t).state !== 'resolved') ? 'name_gone' : null) ??
			(sources.length > 0 ? 'new_information' : null);
		return because ? [{ article, block: block.id, because, ...(sources.length > 0 ? { sources } : {}) }] : [];
	});
	return (await Promise.all(found)).flat();
}
