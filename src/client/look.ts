/** The button of the 3D view. The viewer itself is far larger and comes only when somebody asks. */
for (const place of document.querySelectorAll<HTMLElement>('[data-model]')) {
	const part = (name: string) => place.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
	const open = part('open') as HTMLButtonElement;
	part('off').hidden = true;
	open.hidden = false;
	open.addEventListener('click', () => {
		open.disabled = true;
		part('status').textContent = place.dataset.loading!;
		if (document.querySelector('script[data-viewer-script]')) return void place.dispatchEvent(new Event('model-open'));
		const script = document.createElement('script');
		script.type = 'module';
		script.dataset.viewerScript = '';
		script.addEventListener('load', () => place.dispatchEvent(new Event('model-open')));
		script.addEventListener('error', () => {
			script.remove();
			open.disabled = false;
			part('status').textContent = place.dataset.failed!;
		});
		script.src = place.dataset.viewer!;
		document.head.append(script);
	});
}
