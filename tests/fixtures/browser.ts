/** A real browser for tests, without a package for it: Chrome or Edge as installed, told what to do over its own protocol. */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { onTestFailed } from 'vitest';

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
	key(key: 'Tab' | 'Enter' | 'Escape' | ' ' | 'ArrowDown' | 'ArrowRight' | 'ArrowLeft' | 'End' | 'Backspace'): Promise<void>;
	/** Everything the page asked for, since the tab was opened. */
	sent: Sent[];
	/** What the browser complained about, such as a script that the policy forbids, and each time that a page waits for its graphics (`WAITS`). */
	complaints: string[];
	close(): Promise<void>;
};
/** `apart`: as in another browser, with a storage of its own. */
export type Browser = { tab(options?: { script?: boolean; apart?: boolean }): Promise<Tab>; close(): Promise<void> };

/** A page that hangs answers nothing, so that every wait has an end, long before that of the whole job. */
const LIMIT = 30_000;
const SILENT = 'the browser does not answer';
async function within<T>(task: Promise<T>, what: string): Promise<T> {
	const stop = new AbortController();
	const late = sleep(LIMIT, undefined, { signal: stop.signal }).then(() => {
		throw new Error(`${SILENT}: ${what}`);
	});
	try {
		return await Promise.race([task, late]);
	} finally {
		stop.abort();
		late.catch(() => {});
	}
}

type Send = (method: string, params?: Record<string, unknown>) => Promise<Answer>;
/** After a wait without an end: whether the page itself stands still, only its pictures do, or the whole browser. */
async function stateOf(page: Send, all: Send): Promise<string> {
	const ask = (what: string, task: Promise<unknown>) => {
		const stop = new AbortController();
		return Promise.race([task, sleep(4000, 'no answer', { signal: stop.signal })])
			.catch(String)
			.then((said) => (stop.abort(), `${what}: ${JSON.stringify(said)?.slice(0, 600)}`));
	};
	const value = (expression: string) => page('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }).then(({ result }) => (result as { value: unknown }).value);
	return [
		await ask('the page', value(`[location.href, document.readyState, document.visibilityState, Math.round(performance.now())].join(' ')`)),
		await ask('its next picture', value(`new Promise((done) => requestAnimationFrame(() => done('came')))`)),
		await ask('a picture of it', page('Page.captureScreenshot').then(() => 'came')),
		await ask('its picture after that', value(`new Promise((done) => requestAnimationFrame(() => done('came')))`)),
		await ask('what is open', all('Target.getTargets').then(({ targetInfos }) => (targetInfos as { type: string; url: string }[]).map(({ type, url }) => `${type} ${url}`))),
		await ask('what draws', all('SystemInfo.getInfo').then(({ gpu }) => (gpu as { featureStatus?: unknown }).featureStatus))
	].join('\n');
}

export const WAITS = 'the page waits for its graphics: readPixels without a pixel buffer';
/** Runs before the code of each page and of each worker. A browser says nothing of such a wait where it has a graphics card. */
const REPORT_WAITS = `(() => {
	for (const kind of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
		const like = globalThis[kind]?.prototype;
		if (!like) continue;
		const real = like.readPixels;
		like.readPixels = function (...how) {
			if (kind === 'WebGLRenderingContext' || !this.getParameter(this.PIXEL_PACK_BUFFER_BINDING)) reportWait(String(new Error().stack).split('\\n').slice(2, 4).join(' '));
			return real.apply(this, how);
		};
	}
})()`;

/** Without a graphics card a browser copies each WebGL picture back to show it, and complains of that itself, whatever the page does. */
const COPY = 'GL Driver Message (OpenGL, Performance, GL_CLOSE_PATH_NV, High): GPU stall due to ReadPixels';
const withoutAddress = (text: string) => text.replace(/^\[\.WebGL-0x[0-9a-f]+\]/, '');
/** What of the complaints about an empty page may be left out for others: this one message, with its exact words. */
export const ownCopies = (blank: string[]): Set<string> => new Set(blank.map(withoutAddress).filter((text) => text.startsWith(COPY)));
export const isOwnCopy = (text: string, own: Set<string>): boolean => own.has(withoutAddress(text));
/** A page without any code of the site: one canvas that is only cleared, some times. */
const BLANK = `(async () => {
	const canvas = document.body.appendChild(document.createElement('canvas'));
	const gl = canvas.getContext('webgl2');
	for (let i = 0; gl && i < 8; i++) {
		await new Promise(requestAnimationFrame);
		gl.clearColor(0, i / 8, 1, 1);
		gl.clear(gl.COLOR_BUFFER_BIT);
	}
})()`;

const CODES = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowDown: 40, ArrowRight: 39, ArrowLeft: 37, End: 35, Backspace: 8 };

/** `software`: as on a machine without a graphics card. TEST_BROWSER_SOFTWARE=1 asks for it in all tests. `languages`: those of its reader. */
export async function openBrowser({ software = process.env.TEST_BROWSER_SOFTWARE === '1', languages = '' } = {}): Promise<Browser> {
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
		// Chrome drops a step back after very many steps in a few seconds, which only a test makes (crbug.com/1038223).
		'--disable-ipc-flooding-protection',
		// A runner has no graphics card: then the processor draws.
		'--enable-unsafe-swiftshader',
		...(software ? ['--disable-gpu'] : []),
		...(languages ? [`--accept-lang=${languages}`] : []),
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

	let copies = new Set<string>();
	const browser: Browser = {
		async tab({ script = true, apart = false } = {}) {
			const context = apart ? await send('Target.createBrowserContext') : {};
			const { targetId } = await send('Target.createTarget', { url: 'about:blank', ...context });
			const { sessionId } = (await send('Target.attachToTarget', { targetId, flatten: true })) as { sessionId: string };
			const own = (method: string, params?: Record<string, unknown>) => send(method, params, sessionId);
			const sent: Sent[] = [];
			const complaints: string[] = [];
			let loaded = () => {};
			const reportWaits = async (worker: string) => {
				listeners.set(worker, (method, params) => void (method === 'Runtime.bindingCalled' && complaints.push(`${WAITS} ${params.payload as string}`)));
				await send('Runtime.enable', {}, worker);
				await send('Runtime.addBinding', { name: 'reportWait' }, worker);
				await send('Runtime.evaluate', { expression: REPORT_WAITS }, worker);
				await send('Runtime.runIfWaitingForDebugger', {}, worker);
			};
			listeners.set(sessionId, (method, params) => {
				if (method === 'Page.loadEventFired') loaded();
				if (method === 'Network.requestWillBeSent') {
					const { url, method, postData, headers } = params.request as { url: string; method: string; postData?: string; headers: Record<string, string> };
					sent.push({ url, method, body: postData, headers });
				}
				if (method === 'Log.entryAdded') {
					const { text } = params.entry as { text: string };
					if (!isOwnCopy(text, copies)) complaints.push(text);
				}
				if (method === 'Runtime.bindingCalled') complaints.push(`${WAITS} ${params.payload as string}`);
				// A worker stands still until it has the same report. One that the page ended before that has done nothing.
				if (method === 'Target.attachedToTarget')
					void reportWaits(params.sessionId as string).catch((error: unknown) => {
						if (!/Session with given id not found/.test(String(error))) complaints.push(`a worker without its report: ${String(error)}`);
					});
				if (method === 'Runtime.exceptionThrown') complaints.push(JSON.stringify(params));
			});
			for (const domain of ['Page', 'Network', 'Log', 'Runtime']) await own(`${domain}.enable`);
			await own('Runtime.addBinding', { name: 'reportWait' });
			await own('Page.addScriptToEvaluateOnNewDocument', { source: REPORT_WAITS });
			// Chrome measures the line, and on a full machine calls it 3g; the site does less by itself then.
			await own('Page.addScriptToEvaluateOnNewDocument', { source: `globalThis.NetworkInformation && Object.defineProperty(NetworkInformation.prototype, 'effectiveType', { get: () => '4g' })` });
			await own('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: 'worker' }] });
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
					const answer = own('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }).catch(async (error: Error) => {
						throw error.message.startsWith(SILENT) ? new Error(`${error.message}: ${expression.slice(0, 120)}\n${await stateOf(own, send)}`) : error;
					});
					const { result, exceptionDetails } = (await answer) as {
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
			// Whatever a test fails with, what the browser said is told too, all of it.
			try {
				onTestFailed(() => {
					if (complaints.length > 0) console.error(`The browser complained:\n${complaints.join('\n')}`);
				});
			} catch {
				// Opened before or between the tests.
			}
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
	const blank = await browser.tab({ apart: true });
	await blank.open('data:text/html,<body></body>');
	await blank.run(BLANK);
	// The complaints come a little later than the pictures.
	for (let before = -1; before < blank.complaints.length; await sleep(200)) before = blank.complaints.length;
	copies = ownCopies(blank.complaints);
	await blank.close();
	return browser;
}
