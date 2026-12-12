# Releasing

Pushing a version tag runs `.github/workflows/release.yml`. It tests and builds
both targets, then submits the Chrome zip to the Chrome Web Store and the
Firefox build plus `source.zip` to AMO. Both stores still review the version;
the workflow only replaces the manual uploads.

## Each release

1. Bump `version` in `manifest.json` and `package.json`
   (`npm version X.Y.Z --no-git-tag-version`), commit, push `main`.
2. Write the release notes (plain text, one change per line) to a file, then
   tag with them as the message and push the tag:

   ```sh
   git tag -a vX.Y.Z -F notes.txt
   git push origin vX.Y.Z
   ```

   The tag must match the manifest version, and it must be annotated: the
   workflow refuses a tag without a message. The notes become the AMO release
   notes. The Chrome Web Store has no per-version notes.
3. Watch the run in the Actions tab. When a store approves the version, set
   it in the nomi.zar.mx admin dashboard as usual.

If a store's secrets are missing, its job is skipped with a warning and the
zips are in the run's `release` artifact for a manual upload.

## One-time setup

Create a GitHub environment named `stores` (Settings > Environments) and add
these secrets to it. An environment can also require your approval before
the store jobs run.

### Chrome Web Store

| Secret | Where it comes from |
|---|---|
| `CLIENT_ID`, `CLIENT_SECRET`, `REFRESH_TOKEN` | Printed by `npx chrome-webstore-upload-keys`, run in a terminal with a browser (it is interactive) |
| `CWS_PUBLISHER_ID` | The id after `devconsole/` in the Chrome Web Store developer dashboard URL |

The helper creates the Google Cloud OAuth client for the Chrome Web Store
API. Sign in with the Google account that owns the item.
The consent screen must be External and published ("In production"):
while it is in Testing, Google expires the refresh token after 7 days.

### Firefox AMO

| Secret | Where it comes from |
|---|---|
| `AMO_JWT_ISSUER`, `AMO_JWT_SECRET` | https://addons.mozilla.org/developers/addon/api/key/ |

Reviewer notes sent with every Firefox version live in
`.github/amo-reviewer-notes.txt`.
