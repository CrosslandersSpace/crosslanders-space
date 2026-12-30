import { describe, expect, it } from 'vitest';
import { unexplained } from '../../tools/test-site/check.ts';

const script = 'An unknown error occurred when fetching the script.';

describe('what the browser complains about while a test site is looked at', () => {
	it('is explained by a connection that was cut', () => {
		expect(unexplained(['Failed to load resource: net::ERR_CONNECTION_RESET', 'the server responded with a status of 404 ()'], 0)).toEqual([]);
		expect(unexplained([script], 1)).toEqual([]);
	});

	it('is a fault when the site said nothing of a cut, or less often', () => {
		expect(unexplained([script], 0)).toEqual([script]);
		expect(unexplained([script, script], 1)).toEqual([script]);
		expect(unexplained([`${script} More.`], 5)).toEqual([`${script} More.`]);
	});

	it('is a fault when something stayed away for good or a script is forbidden', () => {
		const all = ['net::ERR_FAILED', 'Refused to load the script'];
		expect(unexplained(all, 9)).toEqual(all);
	});
});
