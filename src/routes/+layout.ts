import type { LayoutLoad } from './$types';
import Papa from 'papaparse';
import caseSources from '$lib/case-sources.csv?raw';
import sitePages from '$lib/site-pages.csv?raw';
import { tagNames } from '$lib/constants';

export const prerender = true;


export const load: LayoutLoad = () => {

    const sourcesUnprocessed: any[] = Papa.parse(caseSources, { header: true }).data as any;
    const pagesUnprocessed: any[] = Papa.parse(sitePages, { header: true }).data as any;

    let navPages: NavPage[] = pagesUnprocessed.map((navPage): NavPage => {
        return {
            slug: navPage.slug,
            folder: navPage.folder,
            strap: navPage.strap,
            title: navPage.title,
            subtitle: navPage.subtitle,
            iref: navPage.iref,
            icaption: navPage.icaption,
            rss: navPage.rss,
            spotify: navPage.spotify,
            apple: navPage.apple,
            amazon: navPage.amazon,
            tableStyle: navPage.tableStyle
        }
    })

    let sources: Source[] = sourcesUnprocessed.map((source): Source => {
        let tags: string[] = [];

        for (let tag of tagNames) {
            if (!!(source as any)[tag]) {
                tags.push(tag);
            }
        }

        return {
            slug: source.slug,
            media: source.media.trim(),
            headline: source.headline,
            subhead: source.subhead,
            date: new Date(source.date),
            publisher: source.publisher,
            href: source.href,
            // With no image of its own, a source shows its media type's icon,
            // static/img/media-<type>.svg ("press release" → media-press-release.svg).
            iref: source.iref || `media-${source.media.trim().toLowerCase().replace(/\s+/g, '-')}.svg`,
            tags: tags
        };
    });

    return {
        sources,
        navPages
    };
};
