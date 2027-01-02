import { tell as tellLine } from './told.ts';

/** Loads the viewer the first time and tells it to open this place. It is far larger than all else, so it comes only when somebody asks. */
export function openViewer(place: HTMLElement, detail: unknown = null): void {
	const tell = () => place.dispatchEvent(new CustomEvent('model-open', { detail }));
	const there = document.querySelector<HTMLScriptElement>('script[data-viewer-script]');
	if (there?.dataset.viewerScript === 'ready') return void tell();
	// On its way for another place, where the reader may no longer be: this one waits for it too.
	const script = there ?? document.createElement('script');
	script.addEventListener('load', tell);
	script.addEventListener('error', () => {
		script.remove();
		place.querySelector<HTMLButtonElement>('[data-part="open"]')!.disabled = false;
		tellLine(place.querySelector<HTMLElement>('[data-part="status"]')!, place.dataset.failed);
	});
	if (there) return;
	script.type = 'module';
	script.dataset.viewerScript = '';
	script.addEventListener('load', () => (script.dataset.viewerScript = 'ready'));
	script.src = place.dataset.viewer!;
	document.head.append(script);
}
