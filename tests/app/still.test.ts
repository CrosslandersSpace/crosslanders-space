import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const heard = new Map<string, () => void>();
const happens = (type: string) => heard.get(type)!();
beforeEach(() => {
	vi.useFakeTimers();
	vi.resetModules();
	heard.clear();
	vi.stubGlobal('addEventListener', (type: string, act: () => void) => void heard.set(type, act));
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

it('draws at once while nothing is held, and once after the release while something is', async () => {
	const { whenLetGo } = await import('../../src/client/still.ts');
	const draw = vi.fn();
	const ask = whenLetGo(draw);
	ask();
	expect(draw).toHaveBeenCalledTimes(1);
	happens('pointerdown');
	ask();
	ask();
	happens('pointerup');
	// The click comes now.
	expect(draw).toHaveBeenCalledTimes(1);
	vi.runAllTimers();
	expect(draw).toHaveBeenCalledTimes(2);
	ask();
	expect(draw).toHaveBeenCalledTimes(3);
});

it('waits for the second release if the next press begins before the first one is done with', async () => {
	const { whenLetGo } = await import('../../src/client/still.ts');
	const draw = vi.fn();
	const ask = whenLetGo(draw);
	happens('pointerdown');
	ask();
	happens('pointerup');
	happens('pointerdown');
	vi.runAllTimers();
	expect(draw).not.toHaveBeenCalled();
	ask();
	happens('pointerup');
	vi.runAllTimers();
	expect(draw).toHaveBeenCalledTimes(1);
});
