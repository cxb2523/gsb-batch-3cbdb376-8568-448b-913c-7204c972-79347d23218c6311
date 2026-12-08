# Contributing to Glassen

Rust owns geometry and motion in `crates/glass-core`. Web adapters own input, rendering and resource cleanup in `www/goo`; `src` exposes the package entry points. Keep the equations in the shared shader and generate the browser copy with `scripts/gen-shader.py`.

Run `npm ci`, then `npm run check`, `npm run test:web` and `npm run verify:package`. The package check installs the archive in a clean project and exercises rendering, source updates, context restoration and disposal in Chrome. It requires Chrome; CI installs it with Playwright. `npm run check` requires Rust 1.100 or newer. Use `scripts/slot.sh` for local Rust commands to share this Mac's build budget.

For documentation, edit `docs/` and the runnable example in `examples/docs.js`. Run `npm run build:docs -- docs/snippets`, then `mint validate` and `mint broken-links` in `docs/`. The generated previews use the package exports. Mintlify supplies `/llms.txt` and `/llms-full.txt` from the published pages.

## Releases

Use Changesets, as in crt-shader. Run `npm run changeset` for a package change: patch for compatible fixes, minor for compatible additions, major for breaking changes. Include a short release note. Site-only docs and tests do not need a changeset.

A push to `main` runs verification and opens a **Release glassen** version PR when changesets exist. Review and merge that PR to publish. The workflow packs the verified version, then publishes from a separate job using npm's GitHub OIDC authentication. Only that job can request an identity token. It creates the GitHub release and tag; no npm credential belongs in the repository.

The first release can be published locally with `npm publish /absolute/path/to/artifacts/glassen-0.1.0.tgz --access public` after verification and npm's browser confirmation. Later releases use the workflow. npm versions are immutable: check the registry before retrying a failed publication.

### Connect npm once

In the Glassen package's npm settings, add a GitHub Actions trusted publisher:

| Field | Value |
| --- | --- |
| Owner | `OutThisLife` |
| Repository | `glassen` |
| Workflow | `release.yml` |
| Environment | `npm` |
| Allowed action | Direct `npm publish` |

Create the GitHub environment `npm`, restricted to `main`, and enable Actions to create pull requests. Once the npm binding is saved, set the repository variable `NPM_TRUSTED_PUBLISHING=enabled`. Until then, the publish job reports the missing setup. Verification and version PRs still work. This matches [npm's trusted publishing setup](https://docs.npmjs.com/trusted-publishers/).

Keep third-party notices and artwork credits. Review the archive's file list before release; recording sessions and demo artwork do not belong in the npm package. The [porting guide](PORTING.md) defines the checks a new host must pass before it is listed as supported.
