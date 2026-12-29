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
/** How many topics are in sight at once. The others are one step deeper. */
export const FEW = 3;

/**
 * What one can ask first: the same on the front page and on the page of the place. `lacks`: what this release does not
 * have, as far as the page knows it. The front page does not ask for that.
 */
export function firstChoices(place: Talking, here: string, language: Language, m: Messages, { lacks = [], topics = QUESTION_TOPICS }: { lacks?: ('story' | 'path' | 'places')[]; topics?: readonly QuestionTopic[] } = {}): Choice[] {
	const has = (what: (typeof lacks)[number], choice: Choice) => (lacks.includes(what) ? [] : [choice]);
	const more: Choice = { href: `${here}?show=more`, words: m.talk.world.more };
	if (place === 'world')
		return [
			{ href: `${here}?show=ways`, words: m.talk.world.ways, go: true },
			...asksOf('world', ['crosslands'], here, language),
			{ href: `${here}?show=people`, words: TALK.world.folk!.ask[language] },
			...has('story', { href: `${here}?story=main`, words: m.talk.world.story, small: m.talk.world.spoilers }),
			more
		];
	if (place === 'start')
		return [
			...has('path', { href: `${here}?show=next`, words: m.talk.start.next, go: true }),
			...asksOf('start', ['daily', 'storm'], here, language),
			...has('places', { href: `${here}?show=places`, words: m.talk.start.places }),
			more
		];
	return [
		...topics.slice(0, FEW).map((topic): Choice => ({ href: `${here}?topic=${topic}`, words: m.questions.topic[topic] })),
		...(topics.length > FEW ? [{ href: `${here}?show=topics`, words: m.talk.questions.more }] : []),
		{ href: `${here}?show=players`, words: m.talk.questions.players }
	];
}
