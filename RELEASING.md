# Releasing `@payload-kit/*`

Packages are versioned on `develop` with Changesets and published automatically on merge to `main` via `.github/workflows/release.yml` using npm Trusted Publishing (OIDC).

## Cutting a release

Run these steps on `develop` before opening the PR to `main`:

1. Record the changeset(s): `pnpm changeset` (select changed packages, bump level, and a one-line summary).
2. Apply versions and changelogs: `pnpm version-packages`. Confirm each affected `packages/*/package.json` bumped as expected, `packages/*/CHANGELOG.md` gained the new entry, and the `.changeset/*.md` file(s) were consumed.
3. Run the verification gate in `AGENTS.md` and confirm every check exits `0`.
4. Commit and merge `develop` into `main`.

Done when `.github/workflows/release.yml` exits `0` on `main`, `npm view <pkg> dist-tags` shows the new version, and the matching git tags and GitHub Releases exist.

## Prerelease mode

Changesets stores prerelease state in `.changeset/pre.json`.

- **Enter prerelease** (for example `alpha` or `beta`): run `pnpm changeset pre enter <tag>`, then cut releases with the steps above. Packages publish under the `<tag>` npm dist-tag.
- **Exit to stable (`latest`)**: run `pnpm changeset pre exit`, then `pnpm version-packages` to promote packages to their stable version (for example `0.1.0`), verify, and merge to `main`.

## Onboarding a new package

npm requires a package to exist on the registry before Trusted Publishing can be attached.

1. Set the new package version to an initial prerelease (for example `0.1.0-alpha.0`) and confirm `publishConfig.access` is `"public"` and `repository` points to `https://github.com/gngz/payload-kit.git` with the package `directory`.
2. Build and publish once manually with `npm login`:
   ```bash
   pnpm --filter @payload-kit/<slug> build
   pnpm --filter @payload-kit/<slug> publish --access public --tag alpha --no-git-checks
   ```
3. Attach GitHub Actions as Trusted Publisher with publish permission:
   ```bash
   npm trust github @payload-kit/<slug> --repo gngz/payload-kit --file release.yml --allow-publish -y
   ```
4. Verify with `npm trust list @payload-kit/<slug>` that `file` is `release.yml`, `repository` is `gngz/payload-kit`, and `permissions` includes `publish`.

## Trusted Publishing invariants

Keep these properties intact in `.github/workflows/release.yml`:

- Grant `id-token: write` and `contents: write` on the release job.
- Use Node 26 (bundles npm >= 11.5.1 required for OIDC).
- Omit `registry-url` from `actions/setup-node` and omit `NPM_TOKEN` / `NODE_AUTH_TOKEN` from `env` so npm authenticates via OIDC and attaches provenance automatically.
- Keep `release.yml` as the exact workflow filename registered with npm Trusted Publishers.
