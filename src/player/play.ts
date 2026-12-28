import { isInstrument, isScore, type SongPart } from '../lib/contracts/songs.ts';
import { Band, lateness, Playing, songOf, type Row, type Sound } from '../lib/songs/engine.ts';
import { clockText, type ForPlayer } from '../lib/songs/words.ts';

const get = async (path: string) => {
	const answer = await fetch(path);
	if (!answer.ok) throw new Error(String(answer.status));
	return answer;
};
type Shown = { row: Row; box: HTMLInputElement; choice: HTMLSelectElement; note: HTMLElement; asked: string | null };

/** Connects the parts of the page with the band. All words are in the page. Nothing plays before the reader asks. */
async function open(place: HTMLElement, sound: AudioContext): Promise<void> {
	const part = <E extends HTMLElement>(name: string) => place.querySelector<E>(`[data-part="${name}"]`)!;
	/** null: in a list, where the button of the song stays. */
	const button = place.querySelector<HTMLButtonElement>('[data-part=open]');
	let closed = false;
	const ends: (() => void)[] = [() => void sound.close()];
	const end = () => {
		closed = true;
		for (const one of ends) one();
	};
	place.addEventListener('song-close', end, { once: true });
	const words = place.dataset;
	const say = (text: string | undefined) => void (part('status').textContent = text ?? '');
	try {
		const wanted = (await (await get(words.song!)).json()) as ForPlayer;
		const score: unknown = await (await get(wanted.score)).json();
		if (!isScore(score)) throw new Error('score');
		const song = songOf(score);
		const band = new Band(sound, song);
		/** All files but the first are only for songs that change the sound of the instrument. */
		const files = song.parts.some((p) => p.tone.some(([, value]) => value > 0)) ? undefined : 1;
		const instrument = (id: string) => wanted.instruments.find((i) => i.id === id)!;

		const sounds = new Map<string, Promise<Sound>>();
		const load = async (id: string): Promise<Sound> => {
			const from = instrument(id);
			const settings: unknown = await (await get(from.path)).json();
			if (!isInstrument(settings)) throw new Error('instrument');
			const read = async ({ path }: { path: string }) => {
				const buffer = await sound.decodeAudioData(await (await get(path)).arrayBuffer());
				return { buffer, late: settings.kind === 'sounds' ? lateness(buffer, settings.mark) : 0 };
			};
			return { settings, files: await Promise.all(from.sounds.slice(0, files).map(read)) };
		};
		const soundOf = (id: string): Promise<Sound> => {
			let made = sounds.get(id);
			if (!made) {
				sounds.set(id, (made = load(id)));
				// So that it can be tried again.
				made.catch(() => sounds.delete(id));
			}
			return made;
		};

		const [play, solo, all] = [part('play'), part('solo'), part('all')];
		const [seek, speed, volume] = [part<HTMLInputElement>('seek'), part<HTMLInputElement>('speed'), part<HTMLInputElement>('volume')];
		const labels = JSON.parse(words.parts!) as Record<SongPart, string>;
		const shown: Shown[] = [];
		const isSolo = (row: Row) => row.part.part === 'melody';
		/** For the list around it. */
		const state = () => {
			place.dataset.playing = String(playing.playing);
			place.dispatchEvent(new CustomEvent('song-state', { bubbles: true }));
		};
		const show = () => {
			play.textContent = (playing.playing ? words.pause : words.play)!;
			const text = `${clockText(playing.at)} / ${clockText(song.seconds)}`;
			part('now').textContent = text;
			seek.value = String(playing.at);
			seek.setAttribute('aria-valuetext', text);
			solo.setAttribute('aria-pressed', String(shown.every(({ row }) => row.on === isSolo(row))));
			all.setAttribute('aria-pressed', String(shown.every(({ row }) => row.on)));
			for (const { row, box } of shown) box.checked = row.on;
			if (place.dataset.playing !== String(playing.playing) && 'playing' in place.dataset) state();
		};
		const rows = song.parts.filter((p) => p.part !== 'special').map((p): Row => ({ part: p, on: p.part === 'melody', sound: null, next: 0 }));
		const playing = new Playing(band, rows, show);

		/** Loads what the row now has to play, if it is to be heard. */
		const choose = async (one: Shown) => {
			const id = one.choice.value;
			one.asked = id;
			if (!one.row.on) return;
			const bytes = instrument(id).sounds.slice(0, files).reduce((sum, s) => sum + s.bytes, 0);
			one.note.textContent = sounds.has(id) || bytes === 0 ? '' : words.getting!.replace('{size}', () => (bytes / 1e6).toFixed(1));
			try {
				const made = await soundOf(id);
				// Another one can be chosen by now.
				if (one.asked !== id) return;
				one.note.textContent = '';
				if (one.row.sound !== made) playing.change(one.row, { sound: made });
			} catch {
				if (one.asked === id) one.note.textContent = words.missing!;
			}
		};
		const turn = (one: Shown, on: boolean) => {
			if (one.row.on === on) return;
			playing.change(one.row, { on });
			void choose(one);
		};
		const pattern = part<HTMLTemplateElement>('row').content.firstElementChild!;
		const make = (row: Row) => {
			const own = pattern.cloneNode(true) as HTMLElement;
			const label = labels[row.part.part];
			const one: Shown = { row, box: own.querySelector('input')!, choice: own.querySelector('select')!, note: own.querySelector('[role=status]')!, asked: null };
			own.querySelector('[data-name]')!.textContent = label;
			one.choice.setAttribute('aria-label', words.instrument!.replace('{part}', () => label));
			for (const { id, name, lang, beat, first } of wanted.instruments) {
				if (beat !== (row.part.part === 'rhythm')) continue;
				const chosen = first.includes(row.part.part);
				const option = new Option(name, id, chosen, chosen);
				if (lang) option.lang = lang;
				one.choice.append(option);
			}
			shown.push(one);
			one.box.addEventListener('change', () => turn(one, one.box.checked));
			one.choice.addEventListener('change', () => void choose(one));
			return own;
		};
		part('rows').replaceChildren(...rows.map(make));

		seek.max = String(song.seconds);
		play.addEventListener('click', () => {
			sound.resume().catch(() => {});
			if (playing.playing) playing.pause();
			else playing.play();
		});
		seek.addEventListener('input', () => playing.seek(Number(seek.value)));
		speed.addEventListener('input', () => {
			part('rate').textContent = `${speed.value}%`;
			playing.speed(Number(speed.value) / 100);
		});
		volume.addEventListener('input', () => {
			part('loud').textContent = `${volume.value}%`;
			band.volume.gain.setTargetAtTime(Number(volume.value) / 100, sound.currentTime, 0.01);
		});
		solo.addEventListener('click', () => shown.forEach((one) => turn(one, isSolo(one.row))));
		all.addEventListener('click', () => shown.forEach((one) => turn(one, true)));
		const timer = setInterval(() => playing.playing && show(), 250);
		// A page that is left is silent, also when the browser keeps it.
		const left = () => playing.pause();
		addEventListener('pagehide', left);
		ends.unshift(left, () => clearInterval(timer), () => removeEventListener('pagehide', left));

		await Promise.all(shown.map(choose));
		if (closed) return;
		part('player').hidden = false;
		say('');
		playing.play();
		if (button) {
			button.hidden = true;
			play.focus();
		}
		state();
	} catch {
		if (closed) return;
		end();
		place.removeEventListener('song-close', end);
		place.dataset.gone = 'yes';
		if (button) button.disabled = false;
		say(words.failed);
	}
}

document.addEventListener('song-open', (event) => void open(event.target as HTMLElement, (event as CustomEvent<AudioContext>).detail));
