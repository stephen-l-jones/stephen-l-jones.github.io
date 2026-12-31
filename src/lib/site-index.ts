// The site's pages, read from site-pages.csv, for the sitemap and llms.txt.
import Papa from 'papaparse';
import sitePagesCsv from '$lib/site-pages.csv?raw';
import { siteOrigin } from '$lib/constants';

export interface IndexPage {
	folder: 'articles' | 'cases' | 'exercises';
	slug: string;
	title: string;
	subtitle: string;
}

const folders = ['articles', 'cases', 'exercises'];

export const indexPages: IndexPage[] = (
	Papa.parse(sitePagesCsv, { header: true, skipEmptyLines: true }).data as any[]
)
	.filter((p) => folders.includes(p.folder) && p.slug)
	.map((p) => ({ folder: p.folder, slug: p.slug, title: p.title, subtitle: p.subtitle }));

/** Every page URL on the site, in the order a reader would meet them. */
export function allUrls(): string[] {
	const urls = ['/', '/articles', '/cases', '/exercises'];
	for (const page of indexPages) {
		if (page.folder === 'articles') {
			urls.push(`/articles/${page.slug}`);
		} else if (page.folder === 'exercises') {
			urls.push(`/exercises/${page.slug}/`);
		} else {
			urls.push(`/cases/${page.slug}`, `/cases/${page.slug}/scenario`);
		}
	}
	return urls.map((path) => siteOrigin + path);
}
