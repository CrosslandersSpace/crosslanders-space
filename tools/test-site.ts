/**
 * The public test site: `npm run test-site`. Every command that changes something on the internet knows one Worker only,
 * the one named in test-site/build.ts, and gives it files only. It never reads or prints the login of wrangler.
 */
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { buildPaused, buildSite, CONFIG, NAME, OUT, Refused, ROOT } from './test-site/build.ts';
import { checkSite } from './test-site/check.ts';
import { serve } from './test-site/serve.ts';

const USAGE = `Usage: npm run test-site -- <command>

  build <package> [--articles <file>]   makes the files in dist/test-site and looks at them here
  show [--port <n>]                     gives them out on this machine only
  deploy <package> [--articles <file>]  build, then on the internet, then a look there; back to the version before if something is wrong
  check                                 looks at the site on the internet, if dist/test-site is what is there
  rollback                              back to the version before
  pause                                 only a page that says so, and the workers of the readers go away

The last four need a login: npx wrangler login --scopes account:read user:read workers_scripts:write`;

function wrangler(...args: string[]): { fine: boolean; out: string } {
	const { status, stdout, stderr } = spawnSync(process.execPath, [join(ROOT, 'node_modules/wrangler/bin/wrangler.js'), ...args], {
		cwd: OUT,
		encoding: 'utf8',
		env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }
	});
	return { fine: status === 0, out: `${stdout}${stderr}` };
}
/** Only what cannot have an account in it. */
const versionsOf = (out: string) => out.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g) ?? [];

/** The versions that are there, newest last. null: no login. */
function before(): string[] | null {
	const { fine, out } = wrangler('deployments', 'list', '--name', NAME, '--json');
	if (fine) return (JSON.parse(out.slice(out.indexOf('['), out.lastIndexOf(']') + 1)) as { versions: { version_id: string }[] }[]).flatMap((d) => d.versions.map((v) => v.version_id));
	if (/does not exist|not found|10007/i.test(out)) return [];
	return null;
}

async function look(origin: string): Promise<boolean> {
	const wrong = await checkSite(origin, (words) => console.log(`  ${words}`));
	for (const words of wrong) console.log(`  WRONG ${words}`);
	return wrong.length === 0;
}
async function lookHere(): Promise<boolean> {
	const { origin, server } = await serve(() => join(OUT, 'files'));
	try {
		return await look(origin);
	} finally {
		server.closeAllConnections();
		server.close();
	}
}

/** null: it did not go. */
function send(): string | null {
	const { fine, out } = wrangler('deploy', '--config', CONFIG);
	const address = /https:\/\/[\w.-]+\.workers\.dev/.exec(out)?.[0];
	if (fine && address?.startsWith(`https://${NAME}.`)) return address;
	console.log(out.replace(/[0-9a-f]{32}/g, '(account)'));
	return null;
}
function back(): boolean {
	const { fine, out } = wrangler('rollback', '--name', NAME, '--yes', '--message', 'npm run test-site');
	console.log(fine ? `The version before is back: ${versionsOf(out)[0] ?? ''}` : out.replace(/[0-9a-f]{32}/g, '(account)'));
	return fine;
}

async function make(directory: string, articles: string | undefined): Promise<boolean> {
	console.log(await buildSite({ directory, articles, say: (words) => console.log(words) }));
	console.log('Here:');
	return lookHere();
}

async function run(): Promise<number> {
	const { values, positionals } = parseArgs({ allowPositionals: true, options: { articles: { type: 'string' }, port: { type: 'string' }, address: { type: 'string' } } });
	const [command, directory, ...rest] = positionals;
	if (!command || rest.length > 0 || (command === 'build' || command === 'deploy') !== (directory !== undefined)) return console.error(USAGE), 64;
	if (command === 'build') return (await make(directory!, values.articles)) ? 0 : 1;
	if (command === 'show') {
		const { origin } = await serve(() => join(OUT, 'files'), Number(values.port ?? 4300));
		console.log(origin);
		return new Promise(() => {});
	}
	if (command === 'check') return values.address && (await look(values.address)) ? 0 : 1;
	if (!['deploy', 'rollback', 'pause'].includes(command)) return console.error(USAGE), 64;

	const there = before();
	if (there === null) return console.error('There is no login, or Cloudflare does not answer. The login is said below.\n\n' + USAGE), 1;
	if (command === 'rollback') return back() ? 0 : 1;
	if (command === 'pause') {
		await buildPaused();
		return send() ? 0 : 1;
	}
	if (!(await make(directory!, values.articles))) return console.error('Nothing was sent.'), 1;
	const address = send();
	if (!address) return 1;
	// It takes a moment until every place has the new files.
	for (const wait of [5, 15, 30]) {
		await sleep(wait * 1000);
		console.log(`On the internet: ${address}`);
		if (await look(address)) return 0;
	}
	console.error('The site on the internet is not as it should be.');
	if (there.length > 0) back();
	else {
		await buildPaused();
		send();
	}
	return 1;
}

process.exitCode = await run().catch((error: unknown) => {
	console.error(error instanceof Refused ? `Refused: ${error.message}` : error);
	return 1;
});
