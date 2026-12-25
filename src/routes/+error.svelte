<script lang="ts">
	import { page } from '$app/state';
	import Failure from '../lib/components/Failure.svelte';
	import { MESSAGES } from '../lib/messages.ts';
</script>

<!-- Only for addresses without a known language. The others keep their header and footer. -->
<main><Failure status={page.status} m={MESSAGES.en} /></main>
