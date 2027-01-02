import { describe, expect, it } from 'vitest';
import type { EntityRef, WebProjection, WebQuest } from '../../src/lib/contracts/web.ts';
import { MESSAGES } from '../../src/lib/messages.ts';
import { noAssets } from '../../src/lib/server/assets/source.ts';
import { createMemorySource } from '../../src/lib/server/read-model/memory.ts';
import type { Reader } from '../../src/lib/server/read-model/reader.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import type { Story } from '../../src/lib/server/editorial/stories.ts';
import { elements, textOf } from '../fixtures/html.ts';
import { openPage } from '../fixtures/pages.ts';

const readerOf = (projection: WebProjection): Reader => ({ read: (use) => use(createMemorySource(projection)), close: async () => {} });
const m = MESSAGES.en.stories;
const nameOf = (type: EntityRef['type'], id: string) => sample.texts.find((t) => t.ref.type === type && t.ref.id === id && t.field === 'name' && t.locale === 'en')!.text!;
const storyOf = async (choice: string, projection = sample) => {
	const { data } = await openPage(`/en/guide/world?story=${choice}`, readerOf(projection));
	return (data.content as { story: Story }).story;
};
/** The sample with these quests in the main story. */
const withMain = (...ids: string[]): WebProjection => ({
	...sample,
	entities: sample.entities.map((e) => (e.type === 'quest' ? { ...e, questKind: ids.includes(e.id) ? 'campaign' : 'side_quest' } satisfies WebQuest : e))
});

describe('the stories of the world', () => {
	it('shows who lives there with a portrait, and sends no quest and no title of one', async () => {
		const { body, data } = await openPage('/en/guide/world?show=people');
		const link = elements(body, 'a').find((a) => a.attributes.href === '/en/guide/world?story=3')!;
		expect(textOf(link)).toContain(nameOf('character', '3'));
		expect(elements(link, 'img')[0]!.attributes.src).toMatch(/^\/assets\//);
		// Who has no picture has a sign in its place. A spirit whom the game does not introduce stands with the spirits.
		const without = await openPage('/en/guide/world?show=spirits', undefined, undefined, noAssets);
		const face = elements(without.body, 'a').find((a) => a.attributes.href === '/en/guide/world?story=3')!;
		expect([elements(face, 'img').length, elements(face, 'svg').length, elements(link, 'svg').length]).toEqual([0, 1, 0]);
		const { stories, texts } = data.content as { stories: unknown; texts: { texts: { ref: EntityRef }[] } };
		expect(JSON.stringify(stories)).not.toContain('"quest"');
		expect(JSON.stringify(texts)).not.toContain(nameOf('quest', '4'));
		expect(textOf(body)).not.toContain(nameOf('quest', '4'));
	});
	it('has the quests of somebody closed, with the level that lists each and the way to its dialogue', async () => {
		const { body, title } = await openPage('/en/guide/world?story=3');
		expect(title).toContain(nameOf('character', '3'));
		expect(textOf(body)).not.toContain(nameOf('quest', '4'));
		const way = elements(body, 'a').find((a) => a.attributes.href === '/en/guide/world?story=3&part=0')!;
		expect(textOf(way)).toContain(MESSAGES.en.talk.world.spoilers);
		const open = (await openPage('/en/guide/world?story=3&part=0')).body;
		expect(textOf(open)).toContain(`${nameOf('quest', '4')} ${MESSAGES.en.level} 2`);
		expect(textOf(open)).toContain(m.levels);
		expect(elements(open, 'a').map((a) => a.attributes.href)).toContain('/en/dialogue/4');
	});
	it('puts the main story in the order of the guidance and of the levels, and says of the rest that its place is not confirmed', async () => {
		const story = await storyOf('main', withMain('4', '82', '83', '84'));
		expect(story.of).toBeNull();
		expect(story.parts.map((p) => [p.from, p.chapters.map((c) => c.ref.id)])).toEqual([['path', ['82']], ['levels', ['4']], ['open', ['84']]]);
	});
	it('names every quest of the main story once, without the guidance itself', async () => {
		const ids = sample.entities.flatMap((e) => (e.type === 'quest' && e.id !== '83' ? [e.id] : []));
		const { parts } = await storyOf('main', withMain(...ids, '83'));
		expect(parts.flatMap((p) => p.chapters.map((c) => c.ref.id)).sort()).toEqual([...ids].sort());
	});
	it.each(['?story=999999', '?story=', '?story=main&article=sample-tale', '?story=3&step=sample-tale-one', '?story=3&page=2', '?story=3&part=9', '?story=3&part=00', '?part=0', '?show=all', '?ask=nothing', '?ask=spirits&show=more'])('has no page for %s', async (query) => {
		expect((await openPage(`/en/guide/world${query}`)).status).toBe(404);
	});
	it('has no main story where the release has none', async () => {
		expect((await openPage('/en/guide/world?story=main', readerOf(withMain()))).status).toBe(404);
		expect(textOf((await openPage('/en/guide/world', readerOf(withMain()))).body)).not.toContain(MESSAGES.en.talk.world.story);
	});
});
