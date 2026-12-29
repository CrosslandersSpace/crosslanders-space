import type { Article, ArticleWords } from '../../contracts/articles.ts';
import type { EntityRef } from '../../contracts/web.ts';
import { createArticleSource } from './source.ts';

/* Invented articles, to show and test what an article can do. Nobody has approved them: the pages call them samples. */

const quest = (id: string): EntityRef => ({ type: 'quest', id });
const words = (locale: ArticleWords['locale'], rest: Pick<ArticleWords, 'title' | 'titles' | 'texts' | 'steps'>, over: Partial<ArticleWords> = {}): ArticleWords => ({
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
		subject: 'friendship',
		revision: 2,
		summary: { id: 'sample-garden-summary', kind: 'text', confirmed: true, rests: [] },
		sections: [
			{
				id: 'sample-garden-steps',
				blocks: [
					{ id: 'sample-garden-first', kind: 'text', confirmed: true, rests: [] },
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
						confirmed: true,
						rests: [{ fact: { about: quest('81'), field: 'quest.accept_condition' }, seen: '{"state":"not_read","value":null}' }]
					},
					{ id: 'sample-garden-gone', kind: 'fact', fact: { about: quest('999'), field: 'quest.giver' }, seen: 'given' },
					{ id: 'sample-garden-story', kind: 'quest_connection', confirmed: true, relation: 'narrative_transition', from: quest('81'), to: quest('82') }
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
		subject: 'wilds',
		revision: 2,
		summary: { id: 'sample-draft-summary', kind: 'text', confirmed: true, rests: [] },
		sections: [],
		words: [words('ja', { title: '下書きの見本', titles: {}, texts: { 'sample-draft-summary': ['未承認の文章です。'] } }, { approval: 'draft' })]
	},
	{
		id: 'sample-tale',
		view: 'G14',
		topic: 'overview',
		revision: 2,
		steps: ['sample-tale-one', 'sample-tale-two'],
		summary: { id: 'sample-tale-summary', kind: 'text', confirmed: true, rests: [] },
		sections: [
			{ id: 'sample-tale-land', blocks: [{ id: 'sample-tale-open', kind: 'text', confirmed: true, rests: [] }] },
			{
				id: 'sample-tale-middle',
				step: 'sample-tale-one',
				blocks: [
					{ id: 'sample-tale-guess', kind: 'text', confirmed: false, rests: [] },
					{ id: 'sample-tale-on', kind: 'quest_connection', confirmed: false, relation: 'narrative_transition', from: quest('81'), to: quest('83') }
				]
			},
			{
				id: 'sample-tale-end',
				step: 'sample-tale-two',
				blocks: [
					{ id: 'sample-tale-last', kind: 'text', confirmed: true, rests: [] },
					{ id: 'sample-tale-who', kind: 'fact', fact: { about: quest('82'), field: 'quest.accept_condition' }, seen: 'unknown' }
				]
			}
		],
		words: [
			words('ja', {
				title: '架空の世界の話',
				titles: { 'sample-tale-land': '架空の土地', 'sample-tale-middle': '見本の中ほど', 'sample-tale-end': '見本の結び' },
				steps: { 'sample-tale-one': '見本の前半まで', 'sample-tale-two': '見本の最後まで' },
				texts: {
					'sample-tale-summary': ['これは物語の記事の見本です。'],
					'sample-tale-open': ['ここまでは誰でも読めます。'],
					'sample-tale-guess': ['前半を選んだ人だけが読む文章です。', { term: { type: 'character', id: '3' } }, 'が出てきます。'],
					'sample-tale-last': ['最後まで選んだ人だけが読む文章です。']
				}
			}),
			words('en', {
				title: 'The invented world',
				titles: { 'sample-tale-land': 'An invented land', 'sample-tale-middle': 'The middle of the sample', 'sample-tale-end': 'The end of the sample' },
				steps: { 'sample-tale-one': 'The first half of the sample', 'sample-tale-two': 'All of the sample' },
				texts: {
					'sample-tale-summary': ['This is a sample of an article about a story.'],
					'sample-tale-open': ['Everybody can read this far.'],
					'sample-tale-guess': ['Only who chose the first half reads this. ', { term: { type: 'character', id: '3' } }, ' is in it.'],
					'sample-tale-last': ['Only who chose all of it reads this.']
				}
			})
		]
	},
	{
		id: 'sample-question',
		view: 'C01',
		topic: 'people',
		revision: 2,
		sources: [quest('81'), quest('999')],
		about: [quest('81'), { type: 'item', id: '1' }],
		summary: { id: 'sample-question-answer', kind: 'text', confirmed: true, rests: [] },
		sections: [],
		words: [
			words('ja', { title: '架空の質問ですか?', titles: {}, texts: { 'sample-question-answer': ['はい、質問と答えの見本です。', { term: quest('81') }, 'を見てください。'] } }),
			words('en', { title: 'Is this an invented question?', titles: {}, texts: { 'sample-question-answer': ['Yes, a sample of a question with its answer. See ', { term: quest('81') }, '.'] } })
		]
	}
];
export const sampleArticleSource = createArticleSource(sampleArticles, true);
