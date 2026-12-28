<script lang="ts">
	import { MODES } from '../boards/model.ts';
	import type { PageContext } from '../page-context.ts';

	/** A field for what a board is for. `part`: its name for the script, and the end of its ID. */
	let { part, page }: { part: string; page: PageContext } = $props();
	const t = $derived(page.m.boards);
</script>

<label for="board-{part}">{t.mode}</label>
<select id="board-{part}" data-part={part}>
	{#each MODES as mode (mode)}<option value={mode}>{t.modes[mode]}</option>{/each}
</select>
