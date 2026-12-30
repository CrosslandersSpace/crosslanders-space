import { describe, expect, it } from 'vitest';
import { fillsWindow } from '../../src/lib/fills.ts';
import { withFills } from '../../src/lib/server/fills.ts';

describe('whether a page is one window', () => {
	it.each([
		['/[locale]', {}, 'island'],
		['/[locale]/search', {}, 'room'],
		['/[locale]/dialogue/[quest]', {}, 'room'],
		['/[locale]/[...path]', { content: { kind: 'search' } }, 'room'],
		['/[locale]/[...path]', { content: { kind: 'entity', entity: { type: 'quest' } } }, 'room'],
		['/[locale]/[...path]', { content: { kind: 'entity', entity: { type: 'item' } }, beside: {} }, 'room'],
		['/[locale]/[...path]', { content: { kind: 'records' }, view: { id: 'I03V' } }, 'room'],
		['/[locale]/[...path]', { content: { kind: 'links' }, beside: null, people: null }, 'room'],
		['/[locale]/[...path]', { content: { kind: 'merchants' } }, 'room'],
		['/[locale]/[...path]', { content: { kind: 'not_connected' }, view: { id: 'A01' } }, 'room'],
		['/[locale]/[...path]', { content: { kind: 'not_connected' }, view: { id: 'A02' } }, null],
		['/[locale]/[...path]', { content: { kind: 'not_connected' }, view: { id: 'I04V' }, fashion: true }, 'room'],
		['/[locale]/[...path]', { content: { kind: 'not_connected' }, view: { id: 'I04V' }, fashion: false }, null],
		['/[locale]/rights', {}, null],
		[null, {}, null]
	] as const)('%s %j: %s', (route, data, fills) => {
		expect(fillsWindow(route, data)).toBe(fills);
	});

	it('is noted only when the frame of the page is there too', async () => {
		const locals = {} as App.Locals;
		const page = { content: { kind: 'search' } };
		const event = { locals, route: { id: '/[locale]/[...path]' } };
		await expect(withFills({ ...event, parent: () => Promise.reject(new Error('no frame')) }, page)).rejects.toThrow('no frame');
		expect(locals.fills).toBeUndefined();
		expect(await withFills({ ...event, parent: () => Promise.resolve({}) }, page)).toBe(page);
		expect(locals.fills).toBe(true);
	});
});
