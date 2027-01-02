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
import { deploy, goBack, passedIn, type Cloud } from './test-site/passed.ts';
import { serve } from './test-site/serve.ts';

const USAGE = `Usage: npm run test-site -- <command>

  build <package> [--articles <file>] [--book <folder>] [--assets <folder>]…   makes the files in dist/test-site and looks at them here
  show [--port <n>]                     gives them out on this machine only
  deploy <package> [--articles <file>] [--book <folder>] [--assets <folder>]…  build, then on the internet, then a look there; back to the last one that passed if something is wrong
  check                                 looks at the site on the internet, if dist/test-site is what is there
  rollback                              back to the last version that passed before this one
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
const VERSION = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/;
/** Without the number of the account. */
const show = (out: string) => console.log(out.replace(/\b[0-9a-f]{32}\b/g, '(account)'));
class NoLogin extends Error {}

async function look(origin: string): Promise<boolean> {
	const { wrong, dropped } = await checkSite(origin, (words) => console.log(`  ${words}`));
	for (const words of wrong) console.log(`  WRONG ${words}`);
	console.log(dropped === 0 ? '  No request was dropped.' : `  DROPPED: ${dropped} times no answer came, and the same was asked for again.`);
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

const cloud: Cloud = {
	live: async () => {
		const { fine, out } = wrangler('deployments', 'list', '--name', NAME, '--json');
		if (!fine && /does not exist|10007/i.test(out)) return null;
		if (!fine) throw new NoLogin();
		const all = JSON.parse(out.slice(out.indexOf('['), out.lastIndexOf(']') + 1)) as { created_on: string; versions: { version_id: string }[] }[];
		return all.sort((a, b) => (a.created_on < b.created_on ? -1 : 1)).at(-1)?.versions[0]?.version_id ?? null;
	},
	send: async () => {
		const { fine, out } = wrangler('deploy', '--config', CONFIG);
		const address = /https:\/\/[\w.-]+\.workers\.dev/.exec(out)?.[0];
		const version = VERSION.exec(out.slice(out.search(/Version ID/i)))?.[0];
		if (fine && version && address?.startsWith(`https://${NAME}.`)) return { address, version };
		show(out);
		return null;
	},
	backTo: async (version) => {
		const { fine, out } = wrangler('rollback', version, '--name', NAME, '--yes', '--message', 'npm run test-site');
		if (!fine) show(out);
		return fine;
	},
	pause: async () => {
		await buildPaused();
		return (await cloud.send()) !== null;
	}
};
/** On this PC only, beside the files and not among them. */
const passed = passedIn(join(ROOT, 'dist/test-site-passed.json'));

async function make(directory: string, { articles, assets, book }: { articles?: string | undefined; assets?: string[] | undefined; book?: string | undefined }): Promise<boolean> {
	console.log(await buildSite({ directory, articles, assets, book, say: (words) => console.log(words) }));
	console.log('Here:');
	return lookHere();
}

async function run(): Promise<number> {
	const { values, positionals } = parseArgs({ allowPositionals: true, options: { articles: { type: 'string' }, book: { type: 'string' }, assets: { type: 'string', multiple: true }, port: { type: 'string' }, address: { type: 'string' } } });
	const [command, directory, ...rest] = positionals;
	if (!command || rest.length > 0 || (command === 'build' || command === 'deploy') !== (directory !== undefined)) return console.error(USAGE), 64;
	if (command === 'build') return (await make(directory!, values)) ? 0 : 1;
	if (command === 'show') {
		const { origin } = await serve(() => join(OUT, 'files'), Number(values.port ?? 4300));
		console.log(origin);
		return new Promise(() => {});
	}
	if (command === 'check') return values.address && (await look(values.address)) ? 0 : 1;
	if (!['deploy', 'rollback', 'pause'].includes(command)) return console.error(USAGE), 64;

	// Asks only, so that nothing is made without a login.
	const live = await cloud.live();
	if (command === 'pause') return (await cloud.pause()) ? 0 : 1;
	if (command === 'rollback') {
		const where = await goBack(cloud, passed, live);
		console.log(where ?? 'It did not work.');
		return where ? 0 : 1;
	}
	if (!(await make(directory!, values))) return console.error('Nothing was sent.'), 1;
	const arrived = async (address: string) => {
		// It takes a moment until every place has the new files.
		const waits = [5, 15, 30];
		for (const [i, wait] of waits.entries()) {
			await sleep(wait * 1000);
			console.log(`On the internet: ${address}`);
			const fine = await look(address).catch((error: unknown) => {
				console.log(`  WRONG the look came to no end: ${error instanceof Error ? error.message : String(error)}`);
				return false;
			});
			if (fine) {
				console.log(i === 0 ? 'It passed at the first try.' : `It passed ONLY AT TRY ${i + 1} of ${waits.length}: what was wrong before is said above.`);
				return true;
			}
		}
		return false;
	};
	return (await deploy(cloud, passed, arrived, (words) => console.error(words))) ? 0 : 1;
}

process.exitCode = await run().catch((error: unknown) => {
	if (error instanceof NoLogin) console.error('There is no login, or Cloudflare does not answer. The login is said below.\n\n' + USAGE);
	else console.error(error instanceof Refused ? `Refused: ${error.message}` : error);
	return 1;
});
