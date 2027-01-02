import { keyOf, type Field, type RecordRef } from '../lib/records/model.ts';
import { find, problemOf, say, wordsOf, type Own } from './page.ts';

/** The record of the thing that the page is about. Every answer is saved at once. */
export function connectPanel(root: HTMLElement, { m, store, records, show, onShow }: Own) {
	const ref = { type: root.dataset.type, id: root.dataset.id } as RecordRef;
	const form = find<HTMLFormElement>(root, 'form');
	const status = find(root, 'status');
	const fields = [...form.querySelectorAll('input')];
	onShow((all) => {
		const own = all.find((r) => keyOf(r) === keyOf(ref));
		find(root, 'summary').textContent = `: ${wordsOf(m, own) || m.nothing}`;
		for (const input of fields) {
			const noted = own?.[input.name as Field];
			input.checked = input.type === 'checkbox' ? noted === true : input.value === (noted === undefined ? '' : noted ? 'yes' : 'no');
		}
	}, root);
	form.addEventListener('submit', (event) => event.preventDefault());
	form.addEventListener('change', async ({ target }) => {
		const { name, type, value, checked } = target as HTMLInputElement;
		const answer = type === 'checkbox' ? checked || undefined : value === '' ? undefined : value === 'yes';
		try {
			show((await store.change([{ ref, set: { [name]: answer } }])).records);
			say(status, m.saved);
		} catch (error) {
			// The fields say what is noted, not what was asked for.
			show(records());
			say(status, m.problem[problemOf(error)]);
		}
	});
}
