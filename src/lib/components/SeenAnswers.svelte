<script lang="ts">
	import { NO_NUMBER, type SeenAnswer, type SeenFact, type SeenValue } from '../contracts/seen.ts';
	import type { PageContext } from '../page-context.ts';
	import Digits from './Digits.svelte';
	import TargetLink from './TargetLink.svelte';

	/** What somebody saw in the game: the question, the answer with the day of its report, and how far it goes. */
	let { facts, page }: { facts: SeenFact[]; page: PageContext } = $props();
	const m = $derived(page.m.seen);
	const space = $derived(page.m.systems.space);
	const format = $derived(new Intl.DateTimeFormat(page.m.tag, { dateStyle: 'long', timeZone: 'UTC' }));
	const dayOf = ({ reported: { year, month, day } }: SeenAnswer) => format.format(new Date(Date.UTC(year, month - 1, day)));
	const same = (a: SeenValue | null, b: SeenValue | null) => JSON.stringify(a) === JSON.stringify(b);
	const distinct = <T extends SeenValue | null>(values: T[]) => values.filter((v, i) => values.findIndex((o) => same(o, v)) === i);
	/** What an answer is about beside its record: said, so that nobody takes it for more. */
	const aboutOf = ({ what, place, text, of, level }: SeenFact) => [
		...(place ? [what === 'target_number' || what === 'shown_number' ? m.about.objective : m.about.entry] : []),
		...(text ? [m.about.text] : []),
		...(of ? [m.about.thing] : []),
		...(level !== undefined ? [m.about.level] : [])
	];
	const openOf = ({ what }: SeenFact, answers: SeenAnswer[]) =>
		what === 'offered' ? [m.open.offered]
		: what === 'offered_right_after' && answers.some((a) => a.value === true) ? [m.open.offered_right_after]
		: what === 'shown_at_station' && answers.some((a) => a.value === false) ? [m.open.shown_at_station]
		: [];
	/** Answers of one state are one line, and the same answer has all its days. */
	const lines = $derived(
		facts.flatMap((fact) =>
			[...Map.groupBy(fact.answers, (a) => a.state)].map(([state, answers]) => {
				const files = distinct(answers.flatMap((a) => (a.inFiles === null ? [] : [a.inFiles])));
				const values = distinct(answers.map((a) => a.value));
				const differs = answers.some((a) => a.inFiles !== null && !same(a.inFiles, a.value));
				const [before = '', after = ''] = m.ask[fact.what].replace('{level}', String(fact.level)).split('{of}');
				const disagree = distinct(fact.answers.map((a) => a.value)).length > 1;
				return {
					fact,
					state,
					before,
					after,
					answers: values.map((value) => ({ value, days: [...new Set(answers.filter((a) => same(a.value, value)).map(dayOf))].join(page.m.search.between) })),
					files: state === 'conflict' ? files : [],
					notes: [
						...(state === 'conflict' ? [...(differs ? [m.filesDiffer] : []), ...(disagree ? [m.seenDiffer] : []), ...(!differs && !disagree ? [m.hiddenDiffer] : [])] : []),
						...(aboutOf(fact).length > 0 ? [m.only(aboutOf(fact))] : []),
						...openOf(fact, answers),
						...(fact.partly ? [m.partly] : [])
					].join(space)
				};
			})
		)
	);
</script>

{#snippet answer(value: SeenValue)}{#if typeof value === 'boolean'}{value ? m.yes : m.no}{:else if typeof value === 'number'}<Digits text={String(value)} {page} />{:else if value === NO_NUMBER}{m.noNumber}{:else if typeof value === 'string'}{m.discovered[value]}{:else if 'words' in value}<span lang="">{m.quoted(value.words)}</span>{:else}<TargetLink target={value.recipe} {page} />{/if}{/snippet}

{#each lines as { fact, state, before, after, answers, files, notes }, i (i)}
	<p class="claim" data-state={state} data-seen={fact.what}>
		{state === 'conflict' ? m.conflict : m.checked}: {before}{#if fact.of?.state === 'resolved'}<TargetLink target={fact.of} {page} />{:else if fact.of}{m.something}{/if}{after}: {files.length > 0 ? `${m.inGame}: ` : ''}{#each answers as { value, days }, j (j)}{j > 0 ? ' / ' : ''}{@render answer(value)}{space}{m.reported(days)}{/each}{#if files.length > 0}{`${m.between}${m.inFiles}: `}{#each files as value, j (j)}{j > 0 ? ' / ' : ''}{@render answer(value)}{/each}{/if}{m.end}{space}{notes}
	</p>
{/each}
