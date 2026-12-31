<script lang="ts">
	import PageCardGrid from '../../lib/components/PageCardGrid.svelte';
	import type { PageData } from './$types';
	export let data: PageData;

	let exercisePages = data.navPages.filter((navPage) => navPage.folder === 'exercises');
	import PageHead from '$lib/components/PageHead.svelte';
</script>

<PageHead title="Exercises" />

<PageCardGrid pages={exercisePages} />
