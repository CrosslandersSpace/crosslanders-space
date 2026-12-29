import { QUESTION_TOPICS, type QuestionTopic } from '../contracts/articles.ts';
import type { Messages } from '../messages.ts';
import { TALK } from '../waystation/talk.ts';
import type { Choice } from './choices.ts';

/** The places where somebody talks with the reader. */
export const TALKING = ['world', 'start', 'questions'] as const;
export type Talking = (typeof TALKING)[number];
export const isTalking = (place: string): place is Talking => TALKING.some((t) => t === place);

type Language = 'ja' | 'en';
/** The questions with these IDs, in this order. `here`: the address of the page of the place. */
export const asksOf = (place: 'world' | 'start', ids: readonly string[], here: string, language: Language): Choice[] =>
	ids.flatMap((id) => (TALK[place].asks ?? []).filter((a) => a.id === id).map((a) => ({ href: `${here}?ask=${a.id}`, words: a.ask[language] })));
/** What stands in the list of a place while its answers change. It keeps its place under this name. */
export const listOf = (place: Talking) => `asks-${place}`;

/**
 * All that one can ask, on the front page and beside every answer. `lacks`: what this release does not have, as far as
 * the page knows it; the front page does not ask for that. `now`: the question that is answered.
 */
export function firstChoices(place: Talking, here: string, language: Language, m: Messages, { lacks = [], topics = QUESTION_TOPICS, now = null }: { lacks?: ('story' | 'path' | 'places')[]; topics?: readonly QuestionTopic[]; now?: string | null } = {}): Choice[] {
	const has = (what: (typeof lacks)[number], choice: Choice) => (lacks.includes(what) ? [] : [choice]);
	const asks = (of: 'world' | 'start') => asksOf(of, TALK[of].asks!.map((a) => a.id), here, language).map((c, i) => (TALK[of].asks![i]!.id === now ? { ...c, now: true } : c));
	if (place === 'world')
		return [
			...asks('world'),
			{ href: `${here}?show=people`, words: TALK.world.folk!.ask[language] },
			...has('story', { href: `${here}?story=main`, words: m.talk.world.story, small: m.talk.world.spoilers }),
			{ href: `${here}?show=ways`, words: m.talk.world.ways, go: true }
		];
	if (place === 'start') return [...asks('start'), ...has('places', { href: `${here}?show=places`, words: m.talk.start.places })];
	return topics.map((topic): Choice => ({ href: `${here}?topic=${topic}`, words: m.questions.topic[topic] }));
}
