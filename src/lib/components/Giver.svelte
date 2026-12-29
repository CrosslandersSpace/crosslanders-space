<script lang="ts">
	import type { Target } from '../contracts/web.ts';
	import type { PageContext } from '../page-context.ts';
	import type { Picture } from '../server/assets/shown.ts';
	import TargetLink from './TargetLink.svelte';

	/** A person from whom something comes: the face if there is a picture of it, and always the name. */
	let { who, face, page }: { who: Target; face: Picture | null; page: PageContext } = $props();
</script>

<span class="giver">{#if face}<img src={face.path} width={face.width} height={face.height} alt="" loading="lazy" />{/if}<TargetLink target={who} {page} /></span>

<style>
	.giver {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
	}
	img {
		width: 2.25rem;
		height: 2.25rem;
		border-radius: 50%;
		object-fit: cover;
		object-position: top;
		background: var(--button);
	}
	.giver :global(a) {
		display: inline-flex;
		align-items: center;
		min-width: 2.75rem;
		min-height: 2.75rem;
		font-weight: 700;
	}
</style>
