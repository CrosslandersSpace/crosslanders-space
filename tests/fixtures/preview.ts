/** The site as it was built last (`npm run build`), in the local Workers runtime. */
import { execFile, spawn } from 'node:child_process';
import { createServer, type AddressInfo } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

type Preview = { origin: string; close(): Promise<void> };

/** A free port can be taken by another program before the site has it: then the site gets another one. */
export async function openPreview(times = 3): Promise<Preview> {
	try {
		return await openOnce();
	} catch (e) {
		if (times > 1 && /Port \d+ is already in use/.test(String(e))) return openPreview(times - 1);
		throw e;
	}
}

async function openOnce(): Promise<Preview> {
	const server = createServer();
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as AddressInfo;
	await new Promise((resolve) => server.close(resolve));
	const origin = `http://127.0.0.1:${port}`;
	// Test files run side by side, each with a site of its own.
	const preview = spawn(
		process.execPath,
		['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort', '--bypass-lock'],
		{ cwd: ROOT, env: { ...process.env, VITEST: undefined, TEST_PREVIEW: '1' }, detached: process.platform !== 'win32' }
	);
	let log = '';
	for (const stream of [preview.stdout!, preview.stderr!]) stream.on('data', (data) => (log += data));
	const close = async () => {
		if (!preview.pid || preview.exitCode !== null) return;
		const gone = new Promise((resolve) => preview.once('exit', resolve));
		if (process.platform === 'win32') await promisify(execFile)('taskkill', ['/F', '/T', '/PID', String(preview.pid)]);
		else process.kill(-preview.pid, 'SIGTERM');
		await gone;
	};
	for (let tries = 0; !(await fetch(`${origin}/en`).then((a) => a.ok, () => false)); tries++) {
		if (tries === 120 || preview.exitCode !== null) {
			await close();
			throw new Error(`the site does not start:\n${log}`);
		}
		await sleep(500);
	}
	return { origin, close };
}
