# Glassen documentation

Mintlify reads `docs.json` and the guides here. Run `mint dev --no-open` in this folder to preview. Validate with `mint validate` and `mint broken-links`.

Regenerate the live type demo with `npm run build:docs -- docs/snippets` from the repository root. It compiles the public package example and inlines its WASM so the preview is self-contained. Mintlify generates `/llms.txt`, `/llms-full.txt` and Markdown versions of the pages. After deploying, check these URLs as well as the playground.
