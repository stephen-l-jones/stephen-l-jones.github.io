import { siteOrigin } from '$lib/constants';

export const prerender = true;

export function GET() {
	const body = ['User-agent: *', 'Allow: /', '', `Sitemap: ${siteOrigin}/sitemap.xml`, ''].join('\n');

	return new Response(body, { headers: { 'Content-Type': 'text/plain' } });
}
