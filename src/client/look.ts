import { drawnByProcessor } from '../lib/graphics-card.ts';
import { tell } from './told.ts';
import { openViewer } from './viewer.ts';

/** On a line where every byte counts, or a weak device, the picture stays until somebody asks for more. */
const sparing = () => {
	const { connection, deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
	return connection?.saveData === true || /2g/.test(connection?.effectiveType ?? '') || deviceMemory < 2 || !drawsFast();
};
/** Without a graphics card the page would stand still for seconds while the thing is drawn for the first time. */
let fast: boolean | undefined;
function drawsFast(): boolean {
	if (fast === undefined) {
		const draws = (failIfMajorPerformanceCaveat: boolean) => {
			const context = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat });
			const can = context !== null && !(failIfMajorPerformanceCaveat && drawnByProcessor(context));
			context?.getExtension('WEBGL_lose_context')?.loseContext();
			return can;
		};
		// Where nothing can be drawn at all, the viewer says so at once.
		fast = draws(true) || !draws(false);
	}
	return fast;
}
/** Milliseconds. Who goes through the tiles quickly does not load all of them. */
const RESTS = 200;
const SEEN = new WeakSet<Element>();
/** `wait`: before it comes by itself. */
function connect(place: HTMLElement, wait: number): void {
	if (SEEN.has(place)) return;
	SEEN.add(place);
	const part = (name: string) => place.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
	const open = part('open') as HTMLButtonElement;
	part('off').hidden = true;
	open.hidden = false;
	open.addEventListener('click', () => {
		open.disabled = true;
		tell(part('status'), place.dataset.loading, true);
		openViewer(place);
	});
	// The grades and stages stand as pictures below it: the model follows them.
	const looks = place.closest('[data-look-of]')?.querySelector<HTMLElement>('[data-looks]');
	const follow = () => {
		const [form, chosen] = [place.querySelector<HTMLSelectElement>('[data-place="form"]'), looks?.querySelector<HTMLInputElement>(':checked')?.value];
		if (!form || !chosen || form.value === chosen) return;
		form.value = chosen;
		form.dispatchEvent(new Event('change'));
	};
	looks?.addEventListener('change', follow);
	// It says that it is there just before it makes its choices.
	place.addEventListener('model-look', () => setTimeout(follow));
	// In the middle of a screen the thing itself stands: it comes by itself, over its picture. Who came to change its colour has asked for it.
	if (place.closest('[data-look-of]') && place.checkVisibility() && (place.closest('[data-asked]') || !sparing())) {
		if (wait === 0) return open.click();
		open.disabled = true;
		setTimeout(() => {
			open.disabled = false;
			if (place.isConnected) open.click();
		}, wait);
	}
}
const all = (wait: number) => document.querySelectorAll<HTMLElement>('[data-model]').forEach((place) => connect(place, wait));
all(0);
document.addEventListener('screen-in', () => all(RESTS));
