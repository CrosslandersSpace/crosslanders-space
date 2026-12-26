import { describe, expect, it } from 'vitest';
import type { WebProjection } from '../../src/lib/contracts/web.ts';
import { sample } from '../../src/lib/server/read-model/sample.ts';
import { compare, contentOfProjection, isEqual } from '../../tools/importer/compare.ts';
import { readAddress } from '../../tools/importer/connection.ts';
import { importPackage } from '../../tools/importer/import.ts';
import { command } from '../fixtures/commands.ts';
import { fixture, withPackage, withReferences, type Fixture } from '../fixtures/package.ts';

const read = (address?: string, host?: string) => readAddress({ SPACE_RELEASE_DATABASE: address, SPACE_RELEASE_HOST: host });

describe('the address of the store', () => {
	it('is read into its parts, for a server on this machine', () => {
		expect(read('postgresql://load%40er:p%2Fw@127.0.0.1:5499/space')).toEqual({
			host: '127.0.0.1', port: 5499, user: 'load@er', password: 'p/w', database: 'space', ssl: false
		});
		expect(read('postgres://u@[::1]/space')).toMatchObject({ host: '::1', port: 5432 });
	});

	it.each([
		['none', undefined, undefined, 'address_missing'],
		['no address', 'space', undefined, 'address_not_readable'],
		['another protocol', 'https://u@localhost/x', undefined, 'address_not_readable'],
		['no database', 'postgresql://u@localhost', undefined, 'address_not_readable'],
		['no login', 'postgresql://localhost/x', undefined, 'address_not_readable'],
		['a server elsewhere', 'postgresql://u:p@db.example/x?sslmode=verify-full', undefined, 'host_not_named'],
		['another server than the named one', 'postgresql://u:p@db.example/x?sslmode=verify-full', 'example', 'host_not_named'],
		['this machine although another one is named', 'postgresql://u:p@localhost/x', 'db.example', 'host_not_named'],
		['several servers', 'postgresql://u:p@localhost,db.example/x', undefined, 'host_not_named'],
		['another server in an option', 'postgresql://u:p@localhost/x?host=db.example', undefined, 'address_option_not_allowed'],
		['an option twice', 'postgresql://u@db.example/x?sslmode=verify-full&sslmode=disable', 'db.example', 'address_option_not_allowed'],
		['no encryption', 'postgresql://u:p@db.example/x', 'db.example', 'connection_not_verified'],
		['a certificate that is not checked', 'postgresql://u:p@db.example/x?sslmode=require', 'db.example', 'connection_not_verified'],
		['a missing certificate', 'postgresql://u:p@db.example/x?sslmode=verify-full&sslrootcert=/no/such/file', 'db.example', 'certificate_not_readable']
	])('is refused: %s', (_name, address, host, code) => {
		expect(() => read(address, host)).toThrow(new RegExp(`^${code}$`));
	});

	it('may be elsewhere if that server is named, and then its certificate is checked', () => {
		expect(read('postgresql://u:p@db.example/x?sslmode=verify-full', 'db.example')).toMatchObject({
			host: 'db.example', ssl: { rejectUnauthorized: true }
		});
	});
});

describe('the commands', () => {
	const elsewhere = 'postgresql://somebody:hidden-word@db.example:6543/x?sslmode=verify-full';

	it('show nothing of an address, and take none as an argument', async () => {
		const refused = await command(elsewhere, ['list']);
		expect(refused).toMatchObject({ code: 1, out: '' });
		expect(refused.err).toMatch(/^Refused: host_not_named\./);
		// Nobody listens on port 1.
		const gone = await command('postgresql://somebody:hidden-word@127.0.0.1:1/hidden', ['list']);
		expect(gone.err).toMatch(/^Refused: database_not_available\./);
		for (const args of [['list', elsewhere], ['list', `--database=${elsewhere}`]]) {
			const { code, out, err } = await command(null, args);
			expect({ code, out }).toEqual({ code: 64, out: '' });
			expect(err).not.toMatch(/hidden-word|db\.example/);
		}
	});

	it.each([
		[[]], [['lost']], [['load']], [['list', '1']], [['publish', '1']], [['publish', 'latest', '--channel', 'public']],
		[['publish', '1', '--channel', 'public', '--key', 'a']], [['withdraw', '1', '--key', 'a']], [['approve', '1', '--force']],
		[['approve', '1', '--reason', 'x']], [['check', '.', '--manifest-sha256', '']]
	])('are not guessed: %j', async (args) => {
		const { code, err } = await command(null, args);
		expect(code).toBe(64);
		expect(err).toContain('Usage:');
	});

	it('show why a package is held, grouped and with counts, and do not connect', async () => {
		const f = fixture();
		f.manifest.mode = 'other';
		f.manifest.format_version = 2;
		for (const row of f.datasets['localization/en']!) row.extra_field = 'Hidden words';
		await withPackage(f, async (root) => {
			const { report } = await importPackage(root);
			expect(report.status).toBe('held');
			// Nobody listens there: a connection would be another error.
			const { code, out, err } = await command('postgresql://somebody@127.0.0.1:1/x', ['load', root]);
			expect({ code, err }).toEqual({ code: 2, err: '' });
			expect(out).toMatch(/^Package: held\n {2}held unknown_/);
			expect(out).toContain('  held unknown_mode: 1\n    manifest.mode: 1\n');
			for (const { code: name } of report.issues) {
				const all = report.issues.filter((i) => i.code === name).reduce((sum, i) => sum + (i.count ?? 1), 0);
				expect(out).toMatch(new RegExp(`^ {2}(held|warning) ${name}: ${all}$`, 'm'));
			}
			expect(out).not.toContain('Hidden words');
			expect(out).toContain('Nothing of it can be loaded.');
		});
		const missing = await command('postgresql://somebody@127.0.0.1:1/x', ['load', 'no-such-directory']);
		expect(missing).toMatchObject({ code: 1, err: expect.stringMatching(/^Refused: package_not_readable\./) });
	});
});

describe('a comparison', () => {
	const projected = async (change: (f: Fixture) => void = () => {}) => {
		const f = fixture();
		withReferences(f);
		change(f);
		const { projection, report } = await withPackage(f, (root) => importPackage(root));
		expect(report.status).toBe('accepted');
		return projection!;
	};
	const renumbered = (p: WebProjection, by: number): WebProjection =>
		JSON.parse(JSON.stringify(p), (name, value) => (name === 'label' && typeof value === 'number' ? value + by : value));

	it('does not depend on the numbers of the labels, but on their words', async () => {
		const p = await projected();
		expect(p.labels.length).toBeGreaterThan(0);
		expect(isEqual(compare(contentOfProjection(p), contentOfProjection(renumbered(p, 7))))).toBe(true);
		const other = structuredClone(p);
		other.labels[0]!.text += ' more';
		const changed = Object.values(compare(contentOfProjection(p), contentOfProjection(other)));
		expect(changed.flatMap((d) => d.changed).length).toBeGreaterThan(0);
		expect(changed.flatMap((d) => [...d.added, ...d.removed])).toEqual([]);
	});

	it('names a reference by its ends, and says when only its condition is another one', () => {
		const item = (id: string) => ({ state: 'resolved' as const, ref: { type: 'item' as const, id } });
		const recipe = sample.entities.find((e) => e.type === 'recipe')!;
		const using = (conditional: boolean): WebProjection => {
			const slot = { kind: 'target' as const, target: item('1'), conditional, tags: null, quantity: { state: 'not_given' as const } };
			const costs = [{ ...recipe, id: '900', options: [{ ...recipe.options[0]!, costs: [slot] }] }];
			return { ...sample, entities: [...sample.entities, ...costs] };
		};
		const [direct, conditional, without] = [using(false), using(true), sample].map(contentOfProjection);
		const name = 'recipe:recipe/900>item/1';
		expect(compare(without!, direct!).reference).toMatchObject({ added: [name], changed: [], removed: [] });
		expect(compare(direct!, conditional!).reference).toMatchObject({ added: [], changed: [name], removed: [] });
	});
});
