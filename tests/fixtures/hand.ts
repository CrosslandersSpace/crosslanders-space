import { expect, vi } from 'vitest';
import type { Tab } from './browser.ts';

/** Presses the first one that is seen, with a real mouse. It fails if something else lies on it. */
export async function press(tab: Tab, selector: string): Promise<void> {
	const find = `[...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.checkVisibility())`;
	await tab.until(find);
	const { x, y, free } = await tab.run<{ x: number; y: number; free: boolean }>(`(() => {
		const e = ${find};
		e.scrollIntoView({ block: 'nearest' });
		const { left, top, width, height } = e.getBoundingClientRect();
		const [x, y] = [left + width / 2, top + height / 2];
		const there = document.elementFromPoint(x, y);
		return { x, y, free: e === there || e.contains(there) };
	})()`);
	expect(free, `${selector} can be hit`).toBe(true);
	for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await tab.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
}
/** Says what it was instead if it does not come. */
export const becomes = (tab: Tab, what: string, wanted: string): Promise<void> => vi.waitFor(async () => expect(await tab.run(what)).toBe(wanted), { timeout: 20_000, interval: 50 });
/** The colours of the thing that is open at the side. Without a graphics card its picture stays until the reader asks for more, as on the machines of GitHub. */
export async function openDyes(tab: Tab): Promise<void> {
	const find = `document.querySelector('[data-part=look] [data-look-of] [data-part=open]')`;
	await tab.until(`${find} && (!${find}.hidden || document.querySelector('[data-dye-open]')?.checkVisibility())`);
	if (await tab.run(`!${find}.hidden && !${find}.disabled`)) await press(tab, '[data-part=look] [data-look-of] [data-part=open]');
	await press(tab, '[data-dye-open]');
}
