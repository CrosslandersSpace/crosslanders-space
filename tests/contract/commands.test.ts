import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer, type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSecureContext, TLSSocket } from 'node:tls';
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

/** Makes the certificates of this test. The runner of the CI has it. */
const openssl = (() => {
	try {
		execFileSync('openssl', ['version'], { stdio: 'ignore' });
		return true;
	} catch {
		return false;
	}
})();

describe('the certificate of the server', () => {
	it.runIf(openssl || process.env.CI)('is checked before the login is sent', async () => {
		const directory = await mkdtemp(join(tmpdir(), 'space-certificate-'));
		const [key, certificate] = [join(directory, 'key.pem'), join(directory, 'certificate.pem')];
		try {
			execFileSync('openssl', [
				'req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '2',
				'-keyout', key, '-out', certificate, '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'
			], { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1' } });
			const secureContext = createSecureContext({ key: await readFile(key), cert: await readFile(certificate) });
			let greetings = 0;
			const server = createServer((socket) => {
				socket.on('error', () => {});
				// The request for encryption, answered with yes. Then the login, which this server only counts.
				socket.once('data', () => {
					socket.write('S');
					const secure = new TLSSocket(socket, { isServer: true, secureContext });
					secure.on('error', () => {});
					secure.on('data', () => {
						greetings++;
						secure.destroy();
					});
				});
			});
			await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
			const { port } = server.address() as AddressInfo;
			const list = (host: string, options: string) =>
				command(`postgresql://somebody:hidden-word@${host}:${port}/hidden?sslmode=verify-full${options}`, ['list']);
			const own = `&sslrootcert=${encodeURIComponent(certificate)}`;
			try {
				// Nobody vouches for it, and then: it is for another name.
				for (const [host, options] of [['localhost', ''], ['127.0.0.1', own]] as const) {
					expect((await list(host, options)).err).toMatch(/^Refused: database_not_available\./);
					expect(greetings).toBe(0);
				}
				await list('localhost', own);
				expect(greetings).toBe(1);
			} finally {
				await new Promise((resolve) => server.close(resolve));
			}
		} finally {
			await rm(directory, { recursive: true, force: true });
		}
	}, 30_000);
});

describe('the commands', () => {
	const elsewhere = 'postgresql://somebody:hidden-word@db.example:6543/x?sslmode=verify-full';

	it('show nothing of an address, and take none as an argument', async () => {
		const [refused, gone, ...asArgument] = await Promise.all([
			command(elsewhere, ['list']),
			// Nobody listens on port 1.
			command('postgresql://somebody:hidden-word@127.0.0.1:1/hidden', ['list']),
			command(null, ['list', elsewhere]),
			command(null, ['list', `--database=${elsewhere}`])
		]);
		expect(refused).toMatchObject({ code: 1, out: '' });
		expect(refused.err).toMatch(/^Refused: host_not_named\./);
		expect(gone.err).toMatch(/^Refused: database_not_available\./);
		expect(asArgument).toHaveLength(2);
		for (const { code, out, err } of asArgument) {
			expect({ code, out }).toEqual({ code: 64, out: '' });
			expect(err).not.toMatch(/hidden-word|db\.example/);
		}
	});

	it.each([
		[[]], [['lost']], [['load']], [['list', '1']], [['publish', '1']], [['publish', 'latest', '--channel', 'public']],
		[['publish', '1', '--channel', 'public', '--key', 'a']], [['withdraw', '1', '--key', 'a']], [['approve', '1', '--force']],
		[['unused', '1']], [['unused', '--key', 'a']], [['remove']], [['remove', 'all']], [['remove', '1', '2']], [['remove', '1', '--reason', 'x']],
		[['approve', '1', '--reason', 'x']], [['check', '.', '--manifest-sha256', '']]
	])('are not guessed: %j', async (args) => {
		const { code, err } = await command(null, args);
		expect(code).toBe(64);
		expect(err).toContain('Usage:');
	});

	it('show a dataset that nobody knows, and what of an accepted package is left out', async () => {
		const f = fixture();
		f.datasets.weather = [{ name: 'Hidden words' }];
		await withPackage(f, async (root) => {
			const { code, out } = await command(null, ['check', root]);
			expect(code).toBe(2);
			expect(out).toContain('  held unknown_dataset: 1\n    This importer does not know the dataset. Nothing of it was read.\n      weather: 1\n');
			expect(out).not.toContain('Hidden words');
		});
		await withPackage(fixture(), async (root) => {
			const { code, out } = await command(null, ['check', root]);
			expect(code).toBe(0);
			expect(out).toMatch(/^Records left out on purpose:\n {2}glossary: \d+ \(words of the game without a public ID\)$/m);
			expect(out).toMatch(/^Texts left out on purpose, in all languages together:$/m);
			expect(out).not.toContain('not explained yet');
		});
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
			expect(out).toContain('  held unknown_mode: 1\n    This is no full export.\n      manifest.mode: 1\n');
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
