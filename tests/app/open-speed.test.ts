/** What a first page of the test site does not wait for. */
import { beforeEach, expect, it, vi } from 'vitest';
import { entityPath } from '../../src/lib/contracts/links.ts';
import { filesOf, openFiles } from '../../src/lib/test-site/files.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { createNameSearch } from '../../src/lib/server/read-model/search.ts';
import { openPage } from '../fixtures/pages.ts';

vi.mock('../../src/lib/server/read-model/search.ts', async (original) => {
	const all = await original<typeof import('../../src/lib/server/read-model/search.ts')>();
	return { ...all, createNameSearch: vi.fn(all.createNameSearch) };
});
beforeEach(() => {
	vi.mocked(createNameSearch).mockClear();
});

const { files, parts } = await filesOf(sample, []);
const site = () => openFiles(async (name) => structuredClone(files.get(name)!), async (number) => parts[number]!);

it.each(['/ja/items/1', '/ja/items', entityPath({ type: 'character', id: '3' }, 'ja')!, '/ja/guide/quests'])('%s is made without the search of the whole release', async (path) => {
	expect((await openPage(path, site().reader('ja'))).status).toBe(200);
	expect(createNameSearch).not.toHaveBeenCalled();
});
it('and that search is still there for who asks for it', async () => {
	const found = await site().reader('ja').read((source) => source.search.find({ text: '', categories: [], method: null, types: ['item'], locale: 'en', offset: 0, limit: 5 }));
	expect(found.hits.length).toBeGreaterThan(0);
	expect(createNameSearch).toHaveBeenCalledTimes(1);
});
