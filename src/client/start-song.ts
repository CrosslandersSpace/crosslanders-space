/** Loads the player, once for a page, and has it open the song of `place`. Call it from the click itself: some browsers let a page make sound only then. */
export function startSong(place: HTMLElement, failed: () => void): void {
	// Sound is made well ahead: with less, a busy computer leaves gaps that sound like crackling.
	const sound = new AudioContext({ latencyHint: 0.17 });
	// It waits for ever where the browser does not allow sound, and fails when the song is left before that.
	sound.resume().catch(() => {});
	// Another song can have taken its place while the player was on its way.
	const begin = () => (place.isConnected ? place.dispatchEvent(new CustomEvent('song-open', { detail: sound, bubbles: true })) : sound.close());
	const there = document.querySelector<HTMLScriptElement>('script[data-player-script]');
	if (there?.dataset.playerScript === 'here') return void begin();
	const script = there ?? document.createElement('script');
	script.addEventListener('load', () => {
		script.dataset.playerScript = 'here';
		begin();
	});
	script.addEventListener('error', () => {
		script.remove();
		void sound.close();
		failed();
	});
	if (there) return;
	script.type = 'module';
	script.dataset.playerScript = '';
	script.src = place.dataset.player!;
	document.head.append(script);
}
