import {
	GUIDE_PLACES,
	ORIGINAL,
	type Block,
	type FactField,
	type FactRef,
	type GuidePlace,
	type PublishedArticle
} from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { EntityRef, Target } from '../../contracts/web.ts';
import { entityKey } from '../read-model/lists.ts';
import { textsOf, type PageTexts } from '../read-model/read.ts';
import type { PageSource } from '../read-model/source.ts';
import { factKey, factOf, fingerprintOf, type Fact } from './facts.ts';
import type { ArticleSource } from './source.ts';

export type ShownBlock = { id: string } & (
	| { kind: 'text'; parts: (string | { target: Target })[] }
	| { kind: 'fact'; about: Target; field: FactField; fact: Fact }
	| { kind: 'quest_connection'; from: Target; to: Target }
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
export type GuideContent = {
	kind: 'guide';
	sample: boolean;
	/** The one that the page is about. null: all of them, with their summaries. */
	place: GuidePlace | null;
	places: { place: GuidePlace; articles: ShownArticle[] }[];
	texts: PageTexts;
};

/** What the blocks name, as far as this release has it. */
async function recordsOf(source: PageSource, blocks: Block[], terms: EntityRef[]) {
	const facts = blocks.flatMap((b): FactRef[] => (b.kind === 'text' ? b.rests.map((r) => r.fact) : b.kind === 'fact' ? [b.fact] : []));
	const unique = (refs: EntityRef[]) => [...new Map(refs.map((r) => [entityKey(r), r])).values()];
	const records = new Map((await source.entities(unique(facts.map((f) => f.about)))).map((e) => [entityKey(e), e]));
	const named = unique([...terms, ...blocks.flatMap((b) => (b.kind === 'quest_connection' ? [b.from, b.to] : []))]);
	// `facts` would leave out what there is nothing to know about.
	const known = new Set([...records.keys(), ...(await source.resultFacts(named)).map((f) => entityKey(f.ref))]);
	const values = new Map(
		facts.flatMap((f) => {
			const record = records.get(entityKey(f.about));
			return record ? [[factKey(f), factOf(record, f.field)] as const] : [];
		})
	);
	return {
		factOf: (f: FactRef) => values.get(factKey(f)),
		targetOf: (ref: EntityRef): Target => (known.has(entityKey(ref)) ? { state: 'resolved', ref } : { state: 'unresolved' })
	};
}
type Records = Awaited<ReturnType<typeof recordsOf>>;

/** Why a block may not say what it said when it was approved. null: nothing speaks against it. */
function objectionTo(block: Block, { factOf, targetOf }: Records): 'changed' | 'gone' | null {
	if (block.kind === 'fact') {
		const fact = factOf(block.fact);
		return !fact ? 'gone' : fact.state === block.seen ? null : 'changed';
	}
	if (block.kind === 'quest_connection')
		return [block.from, block.to].every((ref) => targetOf(ref).state === 'resolved') ? null : 'gone';
	const facts = block.rests.map((r) => ({ seen: r.seen, fact: factOf(r.fact) }));
	if (facts.some((f) => !f.fact)) return 'gone';
	return facts.every((f) => fingerprintOf(f.fact!) === f.seen) ? null : 'changed';
}

/** `place` null: all places, with the summaries alone. */
export async function readGuide(
	articles: ArticleSource,
	source: PageSource,
	place: GuidePlace | null,
	locale: Locale
): Promise<GuideContent> {
	const all = (await articles.articles('G01')).filter((a) => place === null || a.place === place);
	const chosen = all.map((article) => {
		// Every published article has its original.
		const words = [locale, 'en', ORIGINAL].flatMap((l) => article.words.find((w) => w.locale === l) ?? [])[0]!;
		const blocks = [article.summary, ...(place === null ? [] : article.sections.flatMap((s) => s.blocks))];
		return { article, words, blocks };
	});
	const terms = chosen.flatMap(({ words, blocks }) =>
		blocks.flatMap((b) => (b.kind === 'text' ? words.texts[b.id]! : []).flatMap((p) => (typeof p === 'string' ? [] : [p.term])))
	);
	const records = await recordsOf(source, chosen.flatMap((c) => c.blocks), terms);

	const shown = chosen.map(({ article, words }): ShownArticle => {
		const show = (block: Block): ShownBlock => {
			const { id } = block;
			const because = objectionTo(block, records);
			if (because) return { id, kind: 'in_review', because };
			if (block.kind === 'fact')
				return { id, kind: 'fact', about: records.targetOf(block.fact.about), field: block.fact.field, fact: records.factOf(block.fact)! };
			if (block.kind === 'quest_connection')
				return { id, kind: 'quest_connection', from: records.targetOf(block.from), to: records.targetOf(block.to) };
			return { id, kind: 'text', parts: words.texts[id]!.map((p) => (typeof p === 'string' ? p : { target: records.targetOf(p.term) })) };
		};
		return {
			id: article.id,
			lang: words.locale,
			translation: translationOf(article, words.locale, locale),
			revision: article.revision,
			title: words.title,
			summary: show(article.summary),
			sections: place === null ? null : article.sections.map((s) => ({ id: s.id, title: words.titles[s.id]!, blocks: s.blocks.map(show) }))
		};
	});
	const places = GUIDE_PLACES.filter((p) => place === null || p === place).map((p) => ({
		place: p,
		articles: shown.filter((_, i) => chosen[i]!.article.place === p)
	}));
	return { kind: 'guide', sample: articles.sample, place, places, texts: await textsOf(source, places, [], locale) };
}

const translationOf = ({ outdated }: PublishedArticle, shown: Locale, wanted: Locale): TranslationState =>
	shown !== wanted ? (outdated.includes(wanted) ? 'outdated' : 'missing') : shown === ORIGINAL ? 'original' : 'translated';

/** For the editors: the blocks that a release takes off the pages until somebody has read them again. */
export async function blocksToReview(articles: PublishedArticle[], source: PageSource) {
	const all = articles.flatMap((a) => [a.summary, ...a.sections.flatMap((s) => s.blocks)].map((block) => ({ article: a.id, block })));
	const records = await recordsOf(source, all.map((a) => a.block), []);
	return all.flatMap(({ article, block }) => {
		const because = objectionTo(block, records);
		return because ? [{ article, block: block.id, because }] : [];
	});
}

/** undefined: the address chooses none. null: there is no such place. */
export function readGuidePlace(params: URLSearchParams): GuidePlace | null | undefined {
	const wanted = params.get('place');
	return wanted === null ? undefined : (GUIDE_PLACES.find((p) => p === wanted) ?? null);
}
