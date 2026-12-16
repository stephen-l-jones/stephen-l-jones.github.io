<script lang="ts">
	import { page } from '$app/stores';
	import { siteName, siteOrigin } from '$lib/constants';

	/** Page title, without the site name. Leave empty for the home page. */
	export let title = '';
	export let description = '';
	/** An image file name in static/img, or a full URL. */
	export let image = '';
	export let type: 'website' | 'article' = 'website';

	$: fullTitle = title ? `${title} | ${siteName}` : siteName;
	$: url = siteOrigin + $page.url.pathname;
	$: imageUrl = !image ? '' : /^https?:\/\//.test(image) ? image : `${siteOrigin}/img/${image}`;
</script>

<svelte:head>
	<title>{fullTitle}</title>
	<link rel="canonical" href={url} />
	{#if description}
		<meta name="description" content={description} />
		<meta property="og:description" content={description} />
	{/if}
	<meta property="og:site_name" content={siteName} />
	<meta property="og:title" content={title || siteName} />
	<meta property="og:type" content={type} />
	<meta property="og:url" content={url} />
	{#if imageUrl}
		<meta property="og:image" content={imageUrl} />
		<meta name="twitter:card" content="summary_large_image" />
	{:else}
		<meta name="twitter:card" content="summary" />
	{/if}
</svelte:head>
