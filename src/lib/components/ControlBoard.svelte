<script lang="ts">
	import { DEVICES, NAMED_KEYS, PLAIN_KEYS, type ControlKey, type NamedKey, type WebControl } from '../contracts/listed.ts';
	import type { PageContext } from '../page-context.ts';
	import Aside from './Aside.svelte';
	import ClaimState from './ClaimState.svelte';
	import Digits from './Digits.svelte';
	import GameText from './GameText.svelte';

	/** The keys of each device as they lie on it, and under each what it does. */
	let { controls, page }: { controls: WebControl[]; page: PageContext } = $props();
	const m = $derived(page.m.listed);
	/** As on a keyboard, row by row. What is not here follows in the order of the contract. */
	const ROWS = ['escape', ...PLAIN_KEYS.filter((k) => /^f\d/.test(k)), 'tilde', ...[...'1234567890'].map((n) => `digit_${n}`), 'hyphen', 'equals', 'backspace', 'tab', ...'qwertyuiop', 'left_bracket', 'right_bracket', 'backslash', 'caps_lock', ...'asdfghjkl', 'semicolon', 'apostrophe', 'enter', 'left_shift', ...'zxcvbnm', 'comma', 'period', 'slash', 'right_shift', 'left_ctrl', 'left_alt', 'space', 'right_alt', 'right_ctrl'];
	const ORDER = [...ROWS, ...NAMED_KEYS.filter((k) => !ROWS.includes(k))];
	/** What stands on a key is the same in every language, but for those that have a name. */
	const keyText = (key: string) => ((NAMED_KEYS as readonly string[]).includes(key) ? m.keys[key as NamedKey] : key.replace('digit_', '').toUpperCase());
	const all = $derived(controls.flatMap((control) => (control.keys.value ?? []).map((k: ControlKey) => ({ ...k, control }))));
	const boards = $derived(
		DEVICES.map((device) => ({
			device,
			keys: [...Map.groupBy(all.filter((k) => k.device === device), (k) => k.key)].sort(([a], [b]) => ORDER.indexOf(a) - ORDER.indexOf(b))
		})).filter((b) => b.keys.length > 0)
	);
	const without = $derived(controls.filter((c) => !c.keys.value?.length));
	const nameOf = (c: WebControl) => page.spokenOf(c) ?? page.m.systems.numberHere(c.id);
</script>

{#each boards as { device, keys } (device)}
	<h3>{m.devices[device]}</h3>
	<ul data-device={device}>
		{#each keys as [key, uses] (key)}
			<li>
				<kbd><Digits text={keyText(key)} {page} /></kbd>
				{#each uses as { control } (control.id)}<span><GameText word={page.wordOf(control)} {page} /></span>{/each}
			</li>
		{/each}
	</ul>
{/each}
{#if without.length > 0}
	<h3>{m.noKey}</h3>
	<p>{without.map(nameOf).join(page.m.search.between)}</p>
{/if}
{#each controls as control (control.id)}
	<!-- How sure the keys of one are stands at the end, with its name. -->
	<span hidden><ClaimState claim={control.keys} about={nameOf(control)} {page} /></span>
	{#if control.onBindingScreen === false}<Aside words={m.notOnScreen} about={nameOf(control)} />{/if}
{/each}

<style>
	h3 {
		margin: 0.9rem 0 0.35rem;
		font-size: 1rem;
	}
	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(100%, 7.5rem), 1fr));
		gap: 0.4rem;
		margin: 0;
		padding: 0;
		list-style-type: '';
	}
	li {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.2rem;
		margin: 0;
		padding: 0.6rem 0.4rem;
		border-radius: 0.9rem;
		font-size: 0.8125rem;
		line-height: 1.3;
		text-align: center;
		background: var(--button);
	}
	kbd {
		display: grid;
		place-items: center;
		min-width: 2.75rem;
		min-height: 2.5rem;
		margin-block-end: 0.2rem;
		padding: 0 0.6rem;
		border-radius: 0.5rem;
		font: inherit;
		font-weight: 700;
		background: var(--paper);
		box-shadow: 0 0.2rem 0 var(--shadow), 0 0 0 1px var(--quiet);
	}
	[data-device='gamepad'] kbd {
		border-radius: 1.4rem;
	}
	span + span {
		padding-block-start: 0.2rem;
		border-block-start: 1px solid var(--line);
	}
</style>
