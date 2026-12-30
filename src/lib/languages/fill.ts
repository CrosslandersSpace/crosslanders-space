import { marked } from './mark.ts';

type Leaf = string | readonly string[] | ((...given: never[]) => unknown);
/** Some of the words, each one in its place. A word that does not exist in English is an error. */
export type Partly<T> = { readonly [K in keyof T]?: T[K] extends Leaf ? T[K] : Partly<T[K]> };
/** The words that `Own` has not, by their place; of a part of which nothing is there only its name. */
export type Missing<All, Own> = {
	[K in keyof All & string]: K extends keyof Own ? (All[K] extends Leaf ? never : `${K}.${Missing<All[K], Own[K]>}`) : K;
}[keyof All & string];

type Tree = Record<string, unknown>;
const isPart = (value: unknown): value is Tree => typeof value === 'object' && value !== null && !Array.isArray(value);

function english(value: unknown): unknown {
	if (typeof value === 'string') return marked(value);
	if (Array.isArray(value)) return value.map(english);
	if (typeof value === 'function') return (...given: unknown[]) => english((value as (...given: unknown[]) => unknown)(...given));
	return isPart(value) ? Object.fromEntries(Object.entries(value).map(([key, part]) => [key, english(part)])) : value;
}

/** Every word in the own language where there is one, and else in English, marked. */
export function filled<T>(all: T, own: Partly<T> | undefined): T {
	if (own === undefined) return english(all) as T;
	if (!isPart(all)) return own as T;
	return Object.fromEntries(Object.entries(all).map(([key, value]) => [key, filled(value, (own as Tree)[key] as undefined)])) as T;
}

/** The places of all words, as `part.word`. */
export const placesOf = (words: object, before = ''): string[] => Object.entries(words).flatMap(([key, value]) => (isPart(value) ? placesOf(value, `${before}${key}.`) : [before + key]));
