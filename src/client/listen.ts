/** The button of a song. The player, the notes and the sounds come only when somebody asks. */
for (const place of document.querySelectorAll<HTMLElement>('[data-song]')) {
	const part = (name: string) => place.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
	const open = part('open') as HTMLButtonElement;
	part('off').hidden = true;
	open.hidden = false;
	const begin = (sound: AudioContext) => place.dispatchEvent(new CustomEvent('song-open', { detail: sound }));
	open.addEventListener('click', () => {
		open.disabled = true;
		part('status').textContent = place.dataset.loading!;
		// Sound is made well ahead: with less, a busy computer leaves gaps that sound like crackling.
		// Some browsers let a page make sound only from the click itself. Until then nothing here makes any.
		const sound = new AudioContext({ latencyHint: 0.17 });
		void sound.resume();
		if (document.querySelector('script[data-player-script]')) return void begin(sound);
		const script = document.createElement('script');
		script.type = 'module';
		script.dataset.playerScript = '';
		script.addEventListener('load', () => begin(sound));
		script.addEventListener('error', () => {
			script.remove();
			void sound.close();
			open.disabled = false;
			part('status').textContent = place.dataset.failed!;
		});
		script.src = place.dataset.player!;
		document.head.append(script);
	});
}
