<script lang="ts">
	import screen from '../../client/screen.ts?worker&url';
	import starter from '../../client/talk.ts?worker&url';
</script>

<!-- From one step to the next without a new page, and one piece of a long answer at a time. Without them all is there. -->
<svelte:head>
	<script type="module" src={screen}></script>
	<script type="module" src={starter}></script>
</svelte:head>
