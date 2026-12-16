import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/kit/vite';

/** @type {import('@sveltejs/kit').Config} */
const config = {
	// Consult https://kit.svelte.dev/docs/integrations#preprocessors
	// for more information about preprocessors
	preprocess: vitePreprocess(),

	kit: {
		// adapter-auto only supports some environments, see https://kit.svelte.dev/docs/adapter-auto for a list.
		// If your environment is not supported or you settled on a specific environment, switch out the adapter.
		// See https://kit.svelte.dev/docs/adapters for more information about adapters.
		adapter: adapter(),
		prerender: {
			// Nothing links to these files, so name them for the prerenderer.
			entries: ['*', '/sitemap.xml', '/robots.txt', '/llms.txt'],
			// Report broken links and anchors in the build log without stopping the deploy.
			handleHttpError: ({ path, referrer, message }) => {
				console.warn(`Broken link: ${path} (linked from ${referrer}): ${message}`);
			},
			handleMissingId: 'warn'
		},
		paths: {
			//base: process.argv.includes('dev') ? '' : "/business-strategy"
			// base: "/business-strategy"

		}
	}
};

export default config;
