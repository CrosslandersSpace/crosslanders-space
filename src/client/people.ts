import { searchKey } from '../lib/contracts/search-key.ts';

/** The people beside a person get fewer while one types a name. Without this the form leads to the search. */
document.addEventListener('input', (event) => {
	const field = event.target as HTMLInputElement;
	const form = field.closest('[data-people]');
	if (!form) return;
	const wanted = searchKey(field.value);
	const pane = form.parentElement!;
	const people = [...pane.querySelectorAll<HTMLElement>('.people > li')];
	for (const one of people) one.hidden = wanted !== '' && !searchKey(one.textContent).includes(wanted);
	const note = pane.querySelector<HTMLElement>('[data-nobody]')!;
	note.textContent = people.every((one) => one.hidden) ? note.dataset.nobody! : '';
});
