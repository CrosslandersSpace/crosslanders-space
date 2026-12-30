/**
 * How large the pictures of the list of items are. The choice is kept by this browser and is never sent. It is asked for
 * before the list is read in, so that the list does not change under the eyes of the reader.
 */
const KEPT = 'crosslanders-space-tiles';
const SIZES = ['small', 'large'];
const FIELD = 'select[data-tile-size]';
const root = document.documentElement;

const set = (size: string) => {
	if (SIZES.includes(size)) root.dataset['tiles'] = size;
	else delete root.dataset['tiles'];
};
try {
	set(localStorage.getItem(KEPT) ?? '');
} catch {
	// Then it is chosen anew with each page.
}
const show = () => {
	for (const field of document.querySelectorAll<HTMLSelectElement>(FIELD)) {
		field.value = root.dataset['tiles'] ?? '';
		field.closest<HTMLElement>('[data-with-script]')!.hidden = false;
	}
};
document.addEventListener('change', ({ target }) => {
	if (!(target instanceof HTMLSelectElement) || !target.matches(FIELD)) return;
	set(target.value);
	try {
		if (target.value) localStorage.setItem(KEPT, target.value);
		else localStorage.removeItem(KEPT);
	} catch {
		// It holds for this page.
	}
});
document.addEventListener('screen-in', show);
document.addEventListener('DOMContentLoaded', show);
show();
