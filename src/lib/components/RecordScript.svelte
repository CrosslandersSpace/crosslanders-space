<script lang="ts">
	// The bundler makes one finished file of it, as it does for a worker. It runs in the page.
	import url from '../../client/records.ts?worker&url';
</script>

<!-- The only script of the site. src/lib/server/headers.ts names the pages that may load it. -->
<svelte:head><script type="module" src={url}></script></svelte:head>
