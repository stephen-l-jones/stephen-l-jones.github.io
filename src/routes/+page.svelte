<script lang="ts">
	import type { PageData } from './$types';
	import PageCardGrid from '../lib/components/PageCardGrid.svelte';
	export let data: PageData;

	let navPages = data.navPages;
	import PageHead from '$lib/components/PageHead.svelte';
</script>

<PageHead />

<PageCardGrid pages={navPages} />
