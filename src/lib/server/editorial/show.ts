import { ORIGINAL, type Article, type Block, type FactField, type FactRef, type PublishedArticle, type Section } from '../../contracts/articles.ts';
import type { Locale } from '../../contracts/locales.ts';
import type { EntityRef, Target } from '../../contracts/web.ts';
import { entityKey } from '../read-model/lists.ts';
import type { PageSource } from '../read-model/source.ts';
import { mentionsIn } from '../read-model/texts.ts';
import { factKey, factOf, fingerprintOf, type Fact } from './facts.ts';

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
/** What the blocks name, as far as this release has it. */
async function recordsOf(source: PageSource, blocks: Block[], terms: EntityRef[]) {
	const facts = blocks.flatMap((b): FactRef[] => (b.kind === 'text' ? b.rests.map((r) => r.fact) : b.kind === 'fact' ? [b.fact] : []));
	const unique = (refs: EntityRef[]) => [...new Map(refs.map((r) => [entityKey(r), r])).values()];
	const records = new Map((await source.entities(unique(facts.map((f) => f.about)))).map((e) => [entityKey(e), e]));
	const named = unique([...terms, ...blocks.flatMap((b) => (b.kind === 'quest_connection' ? [b.from, b.to] : []))]);
	// `facts` would leave out what there is nothing to know about.
	const known = new Set([...records.keys(), ...(await source.resultFacts(named)).map((f) => entityKey(f.ref))]);
	const withdrawn = new Set<string>();
	for (const ref of named) if (!known.has(entityKey(ref)) && (await source.notShown(ref))) withdrawn.add(entityKey(ref));
	const values = new Map(
		facts.flatMap((f) => {
			const record = records.get(entityKey(f.about));
			return record ? [[factKey(f), factOf(record, f.field)] as const] : [];
		})
	);
	const { labels } = mentionsIn(blocks.flatMap((b) => (b.kind === 'text' ? b.rests.map((r) => values.get(factKey(r.fact))) : [])), []);
	const english = labels.length > 0 ? (await source.words({ own: [], named: [], labels, kinds: [] }, 'en')).labels : [];
	const labelWords = new Map(english.flatMap((l) => (l.fallback === null ? [[l.label, l.text] as const] : [])));
	return {
		factOf: (f: FactRef) => values.get(factKey(f)),
		labelWords,
		targetOf: (ref: EntityRef): Target =>
			known.has(entityKey(ref)) ? { state: 'resolved', ref } : { state: withdrawn.has(entityKey(ref)) ? 'not_shown' : 'unresolved' }
	};
}
type Records = Awaited<ReturnType<typeof recordsOf>>;

/** Why a block may not say what it said when it was approved. null: nothing speaks against it. */
function objectionTo(block: Block, { factOf, targetOf, labelWords }: Records): 'changed' | 'gone' | null {
	if (block.kind === 'fact') {
		const fact = factOf(block.fact);
		return !fact ? 'gone' : fact.state === block.seen ? null : 'changed';
	}
	if (block.kind === 'quest_connection')
		return [block.from, block.to].every((ref) => targetOf(ref).state === 'resolved') ? null : 'gone';
	const facts = block.rests.map((r) => ({ seen: r.seen, fact: factOf(r.fact) }));
	if (facts.some((f) => !f.fact)) return 'gone';
	return facts.every((f) => fingerprintOf(f.fact!, labelWords) === f.seen) ? null : 'changed';
}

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

/** For the editors: the blocks that a release takes off the pages, or in which a thing has lost its name. */
export async function blocksToReview(articles: Article[], source: PageSource) {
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
	return all.flatMap(({ article, block, terms }) => {
		const lost = terms.some((t) => records.targetOf(t).state !== 'resolved');
		const because = objectionTo(block, records) ?? (lost ? ('name_gone' as const) : null);
		return because ? [{ article, block: block.id, because }] : [];
	});
}
