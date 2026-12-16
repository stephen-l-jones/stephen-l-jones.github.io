<script lang="ts">
	import SvelteMarkdown from 'svelte-markdown';
	import { Lexer } from 'marked';
	import Figure from '$lib/components/Figure.svelte';
	import MathEq from '$lib/components/MathEq.svelte';
	import MathEqBlock from '$lib/components/MathEqBlock.svelte';
	import Endnote from '$lib/components/Endnote.svelte';
	import EndnoteParagraph from '$lib/components/EndnoteParagraph.svelte';
	import Link from '$lib/components/Link.svelte';
	import PageHead from '$lib/components/PageHead.svelte';

	export let markdown = '';
	export let navPage: NavPage;

	// Tight list items yield text tokens that contain inline tokens (bold, links).
	// Flag them so Endnote renders the children instead of the raw text.
	function flagNestedText(tokens: any[]) {
		for (const token of tokens) {
			if (token.type === 'text' && token.tokens) token.nested = true;
			if (token.tokens) flagNestedText(token.tokens);
			if (token.items) flagNestedText(token.items);
			if (token.header) flagNestedText(token.header);
			if (token.rows) token.rows.forEach(flagNestedText);
		}
		return tokens;
	}

	$: tokens = flagNestedText(new Lexer().lex(markdown));
</script>

<PageHead title={navPage.title} description={navPage.subtitle} image={navPage.iref} type="article" />

<div class="markdown">
	<div class="markdown-styling" class:table-ruled={navPage.tableStyle === 'ruled'}>
		{#if !!navPage.strap}
			<h5>{navPage.strap}</h5>
		{/if}
		<h1>{navPage.title}</h1>
		{#if !!navPage.subtitle}
			<h4>{navPage.subtitle}</h4>
		{/if}
		<Figure href="/img/{navPage.iref}" credit={navPage.icaption} />
		{#if navPage.rss || navPage.spotify || navPage.apple || navPage.amazon}
			<div class="podcast-icons">
				{#if navPage.rss}<a href={navPage.rss} target="_blank" rel="noopener noreferrer"><img src="/img/rss.svg" alt="RSS" width="30" height="30" /></a>{/if}
				{#if navPage.spotify}<a href={navPage.spotify} target="_blank" rel="noopener noreferrer"><img src="/img/spotify.svg" alt="Spotify" width="30" height="30" /></a>{/if}
				{#if navPage.apple}<a href={navPage.apple} target="_blank" rel="noopener noreferrer"><img src="/img/apple-podcasts.svg" alt="Apple Podcasts" width="30" height="30" /></a>{/if}
				{#if navPage.amazon}<a href={navPage.amazon} target="_blank" rel="noopener noreferrer"><img src="/img/amazon-music.svg" alt="Amazon Music" width="30" height="30" /></a>{/if}
			</div>
		{/if}
		<SvelteMarkdown
			source={tokens}
			renderers={{
				image: Figure,
				link: Link,
				codespan: MathEq,
				code: MathEqBlock,
				paragraph: EndnoteParagraph,
				text: Endnote
			}}
		/>
	</div>
</div>

<style>
	.markdown {
		display: grid;
		flex-direction: column;
		grid-template-columns: minmax(320px, 640px);
		justify-content: center;
	}
	.podcast-icons {
		display: flex;
		flex-direction: row;
		gap: 10px;
		margin: 0.5rem 0;
	}
	:global(.markdown-figure) + .podcast-icons {
		margin-top: -0.8rem;
	}
	:global(.markdown-styling) {
		padding: 18px 0 0 0;
		font-family: var(--markdown-font);
		font-size: 1.1rem;
		color: var(--font-color);
	}
	:global(.markdown-styling h1) {
		font-size: 2.4rem;
		line-height: 1.1;
		margin: 0 0 0.5rem 0;
	}
	:global(.markdown-styling h2) {
		font-size: 1.6rem;
		line-height: 1;
		margin: 2rem 0 0.5rem 0;
	}
	:global(.markdown-styling h3) {
		font-size: 1.2rem;
		line-height: 1;
		margin: 1.3rem 0 0.3rem 0;
	}
	:global(.markdown-styling h4) {
		font-family: var(--body-font);
		font-size: 1rem;
		font-weight: 300;
		color: var(--font-color);
		margin: 0 0 1rem 0;
	}
	:global(.markdown-styling h5) {
		font-family: var(--body-font);
		font-size: 1.1rem;
		font-weight: 600;
		color: var(--font-color);
		margin: 0;
	}
	:global(.markdown-styling h6) {
		font-family: var(--body-font);
		font-size: 1rem;
		font-weight: 300;
		color: var(--font-color);
		margin: 0 0 1rem 0;
	}
	:global(.markdown-styling p) {
		margin: 0 0 1rem 0;
	}
	:global(.markdown-styling a) {
		color: var(--md-a-color);
		text-decoration: none;
	}
	:global(.markdown-styling a):hover {
		text-decoration: underline;
	}
	:global(.markdown-styling a):visited {
		color: var(--md-a-color);
	}
	/* Blockquotes render as pull quotes: text repeated from the body for emphasis. */
	:global(.markdown-styling blockquote) {
		margin: 1.8rem 2rem;
		padding: 0.9rem 0;
		border-top: 2px solid var(--font-color);
		border-bottom: 2px solid var(--font-color);
		font-family: var(--body-font);
		font-size: 1.3rem;
		font-weight: 600;
		line-height: 1.4;
	}
	:global(.markdown-styling blockquote p) {
		margin: 0;
	}
	@media (max-width: 480px) {
		:global(.markdown-styling blockquote) {
			margin: 1.5rem 1rem;
		}
	}
	:global(.markdown-styling .endnote) {
		font-size: 1rem;
	}
	:global(code) {
		font-size: 1.05rem;
		text-decoration: underline;
		text-decoration-color: var(--code-underline-color);
	}
	:global(.markdown-figure) {
		font-family: var(--body-font);
		margin: 1.2rem 0;
	}
	:global(.markdown-styling th) {
		background-color: var(--table-header-color);
	}
	:global(.markdown-styling th),
	:global(.markdown-styling td) {
		padding: 1px 12px;
	}
	:global(.markdown-styling table) {
		margin: 0 auto 1.2rem auto;
	}
	/* tableStyle "ruled": left-aligned, full-width, horizontal rules only. */
	:global(.markdown-styling.table-ruled table) {
		width: 100%;
		margin: 0 0 1.2rem 0;
		border-collapse: collapse;
	}
	:global(.markdown-styling.table-ruled th),
	:global(.markdown-styling.table-ruled td) {
		padding: 4px 12px;
		text-align: left;
		vertical-align: top;
		border-bottom: 1px solid var(--table-header-color);
	}
	:global(.markdown-styling.table-ruled th) {
		background-color: var(--table-header-color);
		border-top: 1px solid var(--font-color);
		border-bottom: 1px solid var(--font-color);
	}
</style>
