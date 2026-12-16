import { allUrls } from '$lib/site-index';

export const prerender = true;

export function GET() {
	const body = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...allUrls().map((url) => `\t<url><loc>${url.replace(/&/g, '&amp;')}</loc></url>`),
		'</urlset>',
		''
	].join('\n');

	return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
}
