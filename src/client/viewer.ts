/** Loads the viewer the first time and tells it to open this place. It is far larger than all else, so it comes only when somebody asks. */
export function openViewer(place: HTMLElement, detail: unknown = null): void {
	const tell = () => place.dispatchEvent(new CustomEvent('model-open', { detail }));
	if (document.querySelector('script[data-viewer-script]')) return void tell();
	const script = document.createElement('script');
	script.type = 'module';
	script.dataset.viewerScript = '';
	script.addEventListener('load', tell);
	script.addEventListener('error', () => {
		script.remove();
		place.querySelector<HTMLButtonElement>('[data-part="open"]')!.disabled = false;
		place.querySelector('[data-part="status"]')!.textContent = place.dataset.failed!;
	});
	script.src = place.dataset.viewer!;
	document.head.append(script);
}
