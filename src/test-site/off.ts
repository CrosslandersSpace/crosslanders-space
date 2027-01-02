import { forget } from './ours.ts';

/** Takes the place of the worker when the test site is paused or its worker is broken: it takes itself away. */
const worker = self as unknown as {
	skipWaiting(): Promise<void>;
	registration: { unregister(): Promise<boolean> };
	addEventListener(type: 'install' | 'activate', listener: (event: { waitUntil(task: Promise<unknown>): void }) => void): void;
};
worker.addEventListener('install', (event) => event.waitUntil(worker.skipWaiting()));
worker.addEventListener('activate', (event) => event.waitUntil(forget().then(() => worker.registration.unregister())));
