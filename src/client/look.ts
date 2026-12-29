import { tell } from './told.ts';
import { openViewer } from './viewer.ts';

/** The button of the 3D view of a thing. */
/** On a line where every byte counts, or a weak device, the picture stays until somebody asks for more. */
const sparing = () => {
	const { connection, deviceMemory = 8 } = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
	return connection?.saveData === true || /2g/.test(connection?.effectiveType ?? '') || deviceMemory < 2;
};
const SEEN = new WeakSet<Element>();
function connect(place: HTMLElement): void {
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
	// In the middle of a screen the thing itself stands: it comes by itself, over its picture.
	if (place.closest('[data-look-of]') && !sparing()) open.click();
}
const all = () => document.querySelectorAll<HTMLElement>('[data-model]').forEach(connect);
all();
document.addEventListener('screen-in', all);
