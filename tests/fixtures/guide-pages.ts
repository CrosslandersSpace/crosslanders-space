import { expect } from 'vitest';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { readerOf, world } from './guide.ts';
import { elements, textOf, type Element } from './html.ts';
import { openPage } from './pages.ts';

/** The main part of a page of the invented world. */
export async function openMain(address: string, projection: WebProjection = world): Promise<Element> {
	const { body } = await openPage(address, readerOf(projection));
	return elements(body, 'main')[0]!;
}
export const words = (root: Element) => textOf(root);
export const hrefs = (root: Element) => elements(root, 'a').map((a) => a.attributes.href!);
/** The address of the first link with these words. */
export function follow(root: Element, text: string): string {
	const link = elements(root, 'a').find((a) => textOf(a).includes(text));
	expect(link, text).toBeDefined();
	return link!.attributes.href!;
}
/** The text of each card or section with a heading of this level, by its heading. */
export const cards = (root: Element, heading: string) =>
	new Map(elements(root, 'section').flatMap((s) => elements(s, heading).slice(0, 1).map((h) => [textOf(h), s] as const)));
/** Words that would promise a time, a stock or that something is possible now. */
export const PROMISES = /\d+ ?(min|hour|second|day)|\bdays? left|remaining|available now|in stock|残り|受注可能|購入可能|在庫|\d+ ?(分|時間|秒|日)/i;
