import { isHttpError, isRedirect } from '@sveltejs/kit';
import { createRawSnippet, type Component } from 'svelte';
import { render } from 'svelte/server';
import { isLocale } from '../../src/lib/contracts/locales.ts';
import type { WebItem, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { sampleAssets } from '../../src/lib/server/assets/sample.ts';
import { noAssets, type AssetSource } from '../../src/lib/server/assets/source.ts';
import { sampleArticleSource } from '../../src/lib/server/editorial/sample.ts';
import { noArticles, type ArticleSource } from '../../src/lib/server/editorial/source.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import { sampleReader, type Reader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { SourceUnavailable, type Outage } from '../../src/lib/server/read-model/source.ts';
import * as frame from '../../src/routes/[locale]/+layout.server.ts';
import * as home from '../../src/routes/[locale]/+page.server.ts';
import * as view from '../../src/routes/[locale]/[...path]/+page.server.ts';
import * as dialogue from '../../src/routes/[locale]/dialogue/[quest]/+page.server.ts';
import * as search from '../../src/routes/[locale]/search/+page.server.ts';
import RootError from '../../src/routes/+error.svelte';
import Frame from '../../src/routes/[locale]/+layout.svelte';
import FrameError from '../../src/routes/[locale]/+error.svelte';
import Home from '../../src/routes/[locale]/+page.svelte';
import View from '../../src/routes/[locale]/[...path]/+page.svelte';
import Dialogue from '../../src/routes/[locale]/dialogue/[quest]/+page.svelte';
import About from '../../src/routes/[locale]/about/+page.svelte';
import Rights from '../../src/routes/[locale]/rights/+page.svelte';
import Search from '../../src/routes/[locale]/search/+page.svelte';
import { inTheirLanguage } from '../../src/lib/server/their-language.ts';
import { page } from './app.ts';
import { readHtml, type Element } from './html.ts';

export const withoutData = (outage: Outage): Reader => ({
	read: async () => {
		throw new SourceUnavailable(outage);
	},
	close: async () => {}
});

/** The sample with so many items, quests and relations that every list has several pages. */
export function longReader(): Reader {
	const item = sample.entities.find((e): e is WebItem => e.type === 'item' && e.uses.length > 0)!;
	const quest = sample.entities.find((e): e is WebQuest => e.type === 'quest')!;
	const ids = Array.from({ length: 120 }, (_, i) => i);
	const items = ids.map((i): WebItem => ({
		...item,
		id: String(1000 + i),
		uses: i === 0 ? ids.flatMap(() => item.uses.slice(0, 1)) : item.uses
	}));
	const quests = ids.map((i): WebQuest => ({ ...quest, id: String(2000 + i), giver: { state: 'resolved', ref: { type: 'character', id: '3' } }, speakers: [] }));
	const added = [...items, ...quests];
	const source = createMemorySource({
		...sample,
		entities: [...sample.entities, ...added],
		texts: [
			...sample.texts,
			...added.map(({ type, id }) => ({ ref: { type, id }, part: null, field: 'name' as const, locale: 'en' as const, text: `Long ${id}` }))
		]
	});
	return { read: (use) => use(source), close: async () => {} };
}

/** The sample with a change. */
export const changed = (change: (copy: WebProjection) => void): Reader => {
	const copy = structuredClone(sample);
	change(copy);
	const source = createMemorySource(copy);
	return { read: (use) => use(source), close: async () => {} };
};

export type Rendered = { title: string; html: string; body: Element; data: Record<string, unknown>; status: number };

/** Runs the loaders and components of one address as the site does. Redirects are not followed. */
export async function openPage(
	address: string,
	data: Reader = sampleReader,
	articles: ArticleSource = data === sampleReader ? sampleArticleSource : noArticles,
	assets: AssetSource = data === sampleReader ? sampleAssets : noAssets
): Promise<Rendered> {
	const url = new URL(address, 'http://localhost');
	const [, locale = '', ...rest] = url.pathname.split('/');
	const path = rest.join('/');
	const quest = /^dialogue\/([^/]+)$/.exec(path)?.[1];
	const params = quest === undefined ? { locale, path } : { locale, quest };
	const load = async (loader: unknown) =>
		(await (loader as (event: unknown) => unknown)({ params, url, route: page.route, parent: async () => page.data, locals: { data, articles, assets } })) as Record<string, unknown>;
	const show = (component: unknown, props: Record<string, unknown>) => render(component as Component, { props });
	const finish = (output: { head: string; body: string }): Rendered => ({
		title: /<title>(.*?)<\/title>/s.exec(output.head)?.[1] ?? '',
		html: inTheirLanguage(output.body),
		body: readHtml(inTheirLanguage(output.body)),
		data: page.data,
		status: page.status
	});
	Object.assign(page, { url, params, route: { id: null }, status: 200, error: null, data: {} });

	if (!isLocale(locale)) {
		page.status = 404;
		return finish(show(RootError, {}));
	}
	const [id, loader, component] =
		path === '' ? ['', home.load, Home] : path === 'search' ? ['/search', search.load, Search] : path === 'rights' ? ['/rights', null, Rights] : path === 'about' ? ['/about', null, About] : quest !== undefined ? ['/dialogue/[quest]', dialogue.load, Dialogue] : ['/[...path]', view.load, View];
	page.route.id = `/[locale]${id}`;
	const outer = await load(frame.load);
	page.data = outer;
	let inner: { head: string; body: string };
	try {
		page.data = { ...outer, ...(loader && (await load(loader))) };
		inner = show(component, { data: page.data });
	} catch (problem) {
		if (!isHttpError(problem)) throw problem;
		Object.assign(page, { status: problem.status, error: problem.body });
		inner = show(FrameError, {});
	}
	const children = createRawSnippet(() => ({ render: () => `<div>${inner.body}</div>` }));
	return finish({ head: inner.head, body: show(Frame, { data: outer, children }).body });
}

/** Where an address that is no page any more leads to. null: it leads nowhere. */
export async function leadsTo(address: string): Promise<[number, string] | null> {
	try {
		await openPage(address);
	} catch (problem) {
		if (isRedirect(problem)) return [problem.status, problem.location];
		throw problem;
	}
	return null;
}
