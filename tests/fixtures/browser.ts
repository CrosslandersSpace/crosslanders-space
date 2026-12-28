/** A real browser for tests, without a package for it: Chrome or Edge as installed, told what to do over its own protocol. */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const PLACES = [
	process.env.TEST_BROWSER_PATH,
	'/usr/bin/google-chrome',
	'/usr/bin/chromium',
	'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
	'C:/Program Files/Google/Chrome/Application/chrome.exe',
	'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
];
type Answer = Record<string, unknown>;
export type Sent = { url: string; method: string; body: string | undefined; headers: Record<string, string> };

export type Tab = {
	open(address: string): Promise<void>;
	/** The value of an expression in the page; a promise is waited for. */
	run<T>(expression: string): Promise<T>;
	until(expression: string): Promise<void>;
	send(method: string, params?: Record<string, unknown>): Promise<Answer>;
	key(key: 'Tab' | 'Enter' | 'Escape' | ' ' | 'ArrowDown' | 'ArrowRight'): Promise<void>;
	/** Everything the page asked for, since the tab was opened. */
	sent: Sent[];
	/** What the browser complained about, such as a script that the policy forbids. */
	complaints: string[];
	close(): Promise<void>;
};
/** `apart`: as in another browser, with a storage of its own. */
export type Browser = { tab(options?: { script?: boolean; apart?: boolean }): Promise<Tab>; close(): Promise<void> };

/** A page that hangs answers nothing, so that every wait has an end, long before that of the whole job. */
const LIMIT = 30_000;
async function within<T>(task: Promise<T>, what: string): Promise<T> {
	const stop = new AbortController();
	const late = sleep(LIMIT, undefined, { signal: stop.signal }).then(() => {
		throw new Error(`the browser does not answer: ${what}`);
	});
	try {
		return await Promise.race([task, late]);
	} finally {
		stop.abort();
		late.catch(() => {});
	}
}

const CODES = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowDown: 40, ArrowRight: 39 };

export async function openBrowser(): Promise<Browser> {
	const path = PLACES.find((p) => p && existsSync(p));
	if (!path) throw new Error('no Chrome or Edge found: say where it is with TEST_BROWSER_PATH');
	const home = await mkdtemp(join(tmpdir(), 'space-browser-'));
	const program = spawn(path, [
		'--headless=new',
		'--remote-debugging-port=0',
		`--user-data-dir=${home}`,
		'--no-first-run',
		'--no-default-browser-check',
		'--disable-background-networking',
		'--disable-extensions',
		// Of several tabs only one is in front, and the others are to work as fast.
		'--disable-background-timer-throttling',
		'--disable-backgrounding-occluded-windows',
		'--disable-renderer-backgrounding',
		// A runner has no graphics card: then the processor draws.
		'--enable-unsafe-swiftshader',
		'--window-size=320,800',
		'about:blank'
	]);
	const address = await new Promise<string>((resolve, reject) => {
		let log = '';
		program.stderr.on('data', (data) => {
			log += data;
			const found = /DevTools listening on (ws:\S+)/.exec(log);
			if (found) resolve(found[1]!);
		});
		program.once('exit', () => reject(new Error(`the browser does not start: ${log}`)));
	});
	const socket = new WebSocket(address);
	await new Promise((resolve, reject) => ((socket.onopen = resolve), (socket.onerror = reject)));
	let last = 0;
	const waiting = new Map<number, { resolve(answer: Answer): void; reject(error: Error): void }>();
	const listeners = new Map<string, (method: string, params: Answer) => void>();
	socket.onmessage = ({ data }) => {
		const { id, result, error, sessionId, method, params } = JSON.parse(String(data));
		if (method) return listeners.get(sessionId)?.(method, params);
		const task = waiting.get(id);
		waiting.delete(id);
		if (error) task?.reject(new Error(`${error.message} ${error.data ?? ''}`));
		else task?.resolve(result);
	};
	const send = (method: string, params: Record<string, unknown> = {}, sessionId?: string) =>
		within(
			new Promise<Answer>((resolve, reject) => {
				waiting.set(++last, { resolve, reject });
				socket.send(JSON.stringify({ id: last, method, params, sessionId }));
			}),
			method
		);

	return {
		async tab({ script = true, apart = false } = {}) {
			const context = apart ? await send('Target.createBrowserContext') : {};
			const { targetId } = await send('Target.createTarget', { url: 'about:blank', ...context });
			const { sessionId } = (await send('Target.attachToTarget', { targetId, flatten: true })) as { sessionId: string };
			const own = (method: string, params?: Record<string, unknown>) => send(method, params, sessionId);
			const sent: Sent[] = [];
			const complaints: string[] = [];
			let loaded = () => {};
			listeners.set(sessionId, (method, params) => {
				if (method === 'Page.loadEventFired') loaded();
				if (method === 'Network.requestWillBeSent') {
					const { url, method, postData, headers } = params.request as { url: string; method: string; postData?: string; headers: Record<string, string> };
					sent.push({ url, method, body: postData, headers });
				}
				if (method === 'Log.entryAdded') complaints.push((params.entry as { text: string }).text);
				if (method === 'Runtime.exceptionThrown') complaints.push(JSON.stringify(params));
			});
			for (const domain of ['Page', 'Network', 'Log', 'Runtime']) await own(`${domain}.enable`);
			await own('Emulation.setDeviceMetricsOverride', { width: 320, height: 800, deviceScaleFactor: 1, mobile: false });
			if (!script) await own('Emulation.setScriptExecutionDisabled', { value: true });
			const tab: Tab = {
				sent,
				complaints,
				send: own,
				async open(address) {
					const done = new Promise<void>((resolve) => (loaded = resolve));
					await own('Page.navigate', { url: address });
					await within(done, address);
				},
				async run<T>(expression: string) {
					const { result, exceptionDetails } = (await own('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })) as {
						result: { value: T };
						exceptionDetails?: { exception?: { description?: string }; text: string };
					};
					if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
					return result.value;
				},
				async until(expression) {
					for (let tries = 0; tries < 400; tries++) {
						if (await tab.run<boolean>(`Boolean(${expression})`)) return;
						await sleep(50);
					}
					throw new Error(`never came true: ${expression}`);
				},
				async key(key) {
					const code = CODES[key];
					const text = key === ' ' ? ' ' : key === 'Enter' ? '\r' : undefined;
					await own('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: code, text });
					await own('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: code });
				},
				close: async () => void (await send('Target.closeTarget', { targetId }))
			};
			return tab;
		},
		async close() {
			const gone = new Promise((resolve) => program.once('exit', resolve));
			await send('Browser.close').catch(() => {});
			await gone;
			// The browser can hold its files a moment longer.
			await rm(home, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
		}
	};
}
