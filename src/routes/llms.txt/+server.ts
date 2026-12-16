// An index for AI tools (see llmstxt.org). Each entry links to the page's
// markdown source, which is easier for a language model to read than HTML.
import { siteName, siteOrigin } from '$lib/constants';
import { indexPages, type IndexPage } from '$lib/site-index';

export const prerender = true;

function entry(page: IndexPage) {
	const link = `- [${page.title}](${siteOrigin}/markdown/${page.slug}.md)`;
	return page.subtitle ? `${link}: ${page.subtitle}` : link;
}

export function GET() {
	const articles = indexPages.filter((p) => p.folder === 'articles');
	const cases = indexPages.filter((p) => p.folder === 'cases');

	const body = [
		`# ${siteName}`,
		'',
		`> Articles and teaching cases on business strategy by ${siteName}.`,
		'',
		`Each link below is the markdown source of a page. The web version of an article is at ${siteOrigin}/articles/<name>, and of a case at ${siteOrigin}/cases/<name>/scenario, where <name> is the markdown file’s name without .md. Each case also has a page of news sources at ${siteOrigin}/cases/<name>.`,
		'',
		'## Articles',
		'',
		...articles.map(entry),
		'',
		'## Cases',
		'',
		...cases.map(entry),
		''
	].join('\n');

	return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
