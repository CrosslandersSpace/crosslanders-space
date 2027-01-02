/** Runs the commands of the importer as a person would, in a process of their own. */
import { spawn, type ChildProcess } from 'node:child_process';
import { connect, createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
/** Of the packages of tests/fixtures/package.ts. */
export const KEY = 'a'.repeat(64);

export type Answer = { code: number | null; out: string; err: string };

/** `address` null: the variable is not set. `started` gets the process, for a test that ends it. */
export async function command(
	address: string | null,
	args: string[],
	{ env = {}, started }: { env?: Record<string, string>; started?: (child: ChildProcess) => void } = {}
): Promise<Answer> {
	const inherited = Object.entries(process.env).filter(([name]) => !/^(PG|SPACE_|TEST_)/.test(name));
	const child = spawn(process.execPath, ['tools/importer/cli.ts', ...args], {
		cwd: ROOT,
		env: { ...Object.fromEntries(inherited), ...env, ...(address === null ? {} : { SPACE_RELEASE_DATABASE: address }) }
	});
	started?.(child);
	let out = '';
	let err = '';
	child.stdout.on('data', (data) => (out += data));
	child.stderr.on('data', (data) => (err += data));
	const code = await new Promise<number | null>((resolve, reject) => child.on('error', reject).on('close', resolve));
	if (address !== null) {
		// Nothing of the address, whatever happened.
		const all = out + err;
		expect(all).not.toMatch(/postgres(ql)?:|\bat \S+ \(/);
		const { hostname, username, password, port } = new URL(address);
		for (const secret of [hostname, username, password, port && `:${port}`]) if (secret) expect(all).not.toContain(secret);
	}
	return { code, out, err };
}

/** The result of a command that has to succeed. */
export async function done<T>(address: string | null, ...args: string[]): Promise<T> {
	const { code, out, err } = await command(address, [...args, '--json']);
	expect(code, `${args[0]}: ${err}${out.slice(-2000)}`).toBe(0);
	return JSON.parse(out) as T;
}

/**
 * Runs a command and kills it when it sends the statement with this name for the nth time. `arrives`:
 * the statement still reaches the server, which finds nobody to answer.
 */
export async function killedAt(address: string, args: string[], statement: string, { nth = 1, arrives = false } = {}): Promise<void> {
	let child: ChildProcess | undefined;
	let killed = false;
	const server = createServer({ noDelay: true }, (client) => {
		const store = connect({ port: Number(new URL(address).port), host: '127.0.0.1', noDelay: true });
		let seen = '';
		let times = 0;
		for (const socket of [client, store]) socket.on('error', () => {});
		client.on('close', () => store.end());
		store.on('close', () => client.destroy());
		store.pipe(client);
		client.on('data', (data) => {
			if (killed) return;
			seen += data.toString('latin1');
			times += seen.split(statement).length - 1;
			// The end may be the beginning of the name.
			seen = seen.includes(statement) ? seen.slice(seen.lastIndexOf(statement) + statement.length) : seen.slice(-statement.length + 1);
			killed = times >= nth;
			if (!killed || arrives) store.write(data);
			if (killed) child!.kill('SIGKILL');
		});
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	try {
		const between = new URL(address);
		between.port = String((server.address() as AddressInfo).port);
		const { code } = await command(between.href, args, { started: (c) => (child = c) });
		expect(killed).toBe(true);
		expect(code).not.toBe(0);
	} finally {
		await new Promise((resolve) => server.close(resolve));
	}
}
