import type { Article, ArticleWords } from '../../contracts/articles.ts';
import type { EntityRef } from '../../contracts/web.ts';
import { createArticleSource } from './source.ts';

/* Invented articles, to show and test what an article can do. Nobody has approved them: the pages call them samples. */

const quest = (id: string): EntityRef => ({ type: 'quest', id });
const words = (locale: ArticleWords['locale'], rest: Pick<ArticleWords, 'title' | 'titles' | 'texts'>, over: Partial<ArticleWords> = {}): ArticleWords => ({
	locale,
	revision: 2,
	approval: 'approved',
	...rest,
	...over
});

export const sampleArticles: Article[] = [
	{
		id: 'sample-garden',
		view: 'G01',
		place: 'village',
		revision: 2,
		summary: { id: 'sample-garden-summary', kind: 'text', rests: [] },
		sections: [
			{
				id: 'sample-garden-steps',
				blocks: [
					{ id: 'sample-garden-first', kind: 'text', rests: [] },
					{ id: 'sample-garden-needs', kind: 'fact', fact: { about: quest('86'), field: 'quest.completion_requires' }, seen: 'given' },
					{ id: 'sample-garden-accept', kind: 'fact', fact: { about: quest('86'), field: 'quest.accept_condition' }, seen: 'unknown' },
					{ id: 'sample-garden-materials', kind: 'fact', fact: { about: { type: 'recipe', id: '7' }, field: 'recipe.materials' }, seen: 'given' }
				]
			},
			{
				id: 'sample-garden-meanwhile',
				blocks: [
					// Written from a fact that is another one by now.
					{
						id: 'sample-garden-old',
						kind: 'text',
						rests: [{ fact: { about: quest('81'), field: 'quest.accept_condition' }, seen: '{"state":"not_read","value":null}' }]
					},
					{ id: 'sample-garden-gone', kind: 'fact', fact: { about: quest('999'), field: 'quest.giver' }, seen: 'given' },
					{ id: 'sample-garden-story', kind: 'quest_connection', relation: 'narrative_transition', from: quest('81'), to: quest('82') }
				]
			}
		],
		words: [
			words('ja', {
				title: '架空の庭の話',
				titles: { 'sample-garden-steps': '最初にすること', 'sample-garden-meanwhile': '待っている間に' },
				texts: {
					'sample-garden-summary': ['これは記事の見本です。', { term: quest('81') }, 'から読み始められます。'],
					'sample-garden-first': ['見本の文章です。', { term: { type: 'item', id: '1' } }, 'の名前は、読む人の言語で表示されます。', { term: quest('999') }, 'は現在のデータにありません。'],
					'sample-garden-old': ['この文章は表示されません。']
				}
			}),
			words('en', {
				title: 'The invented garden',
				titles: { 'sample-garden-steps': 'What to do first', 'sample-garden-meanwhile': 'While you wait' },
				texts: {
					'sample-garden-summary': ['This is a sample of an article. You can begin with ', { term: quest('81') }, '.'],
					'sample-garden-first': ['A sample text. The name of ', { term: { type: 'item', id: '1' } }, ' is in the language of the reader.'],
					'sample-garden-old': ['Nobody sees this sentence.']
				}
			}),
			// Of the first revision, which had another structure.
			words('fr', { title: 'Ancien jardin', titles: {}, texts: {} }, { revision: 1 }),
			words('de', { title: 'Entwurf', titles: {}, texts: {} }, { approval: 'draft' })
		]
	},
	{
		id: 'sample-draft',
		view: 'G01',
		place: 'wilderness',
		revision: 2,
		summary: { id: 'sample-draft-summary', kind: 'text', rests: [] },
		sections: [],
		words: [words('ja', { title: '下書きの見本', titles: {}, texts: { 'sample-draft-summary': ['未承認の文章です。'] } }, { approval: 'draft' })]
	}
];
export const sampleArticleSource = createArticleSource(sampleArticles, true);
