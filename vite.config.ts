import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	// The trace fallback unit tests inject their own `fetcher`, so they only need
	// `VISION_API_URL` to be non-empty for the transport check to pass. Provide a
	// deterministic placeholder in the test environment only; production/dev still
	// read the real variable from the runtime environment.
	test: {
		env: {
			VISION_API_URL: process.env.VISION_API_URL || 'https://vision.test.local/'
		}
	},
	plugins: [
		sveltekit({
			preprocess: vitePreprocess(),
			adapter: adapter()
		})
	]
});
