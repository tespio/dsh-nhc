# dsh-nhc — no-homecalls privacy patch for DeepSeek Harness

A small source patch for **upstream DeepSeek Harness** that disables the stock
unsolicited telemetry, remote configuration, feedback upload, account/import,
hosted search, session-metadata upload and update-check paths.

- **Target:** `dsh-v0.4.0-rc.1` (`a27af8b2726eccfcbdbffc1c79b5100248bb81bc`)
- **Patch:** [`patches/0001-disable-stock-deepseek-homecalls.patch`](patches/0001-disable-stock-deepseek-homecalls.patch)
- **License:** MIT (see [`LICENSE`](LICENSE))

`dsh-nhc` is a patch collection, not a fork. It does not ship ACWeb/company
branding, gateways, certificates, credentials-vault integrations, proxy
hardening or sandbox read masks.

## What the patch changes

| Area | Change | Result |
| --- | --- | --- |
| Remote config | `apps/desktop-host/cordis.patch.yml`: `remote-config` disabled | Desktop no longer fetches `harness.deepseek.com/api/v0/config`. |
| Session telemetry | `packages/bundle/base/cordis.patch.yml`: `session-telemetry-otel` disabled and `mode: DISABLED` | No feedback/OTLP uploads to the stock collector; the stock collector URL was removed from the shipped row. |
| Product analytics | `packages/bundle/web-app/cordis.patch.yml`: `desktop-product-telemetry` and `product-analytics` disabled; analytics `enabled: false` | No desktop/web product telemetry or analytics events. |
| Feedback surfaces | `command-feedback`, `message-feedback`, `ui-message-feedback` disabled | The stock feedback commands/dialog are not mounted. |
| DeepSeek account & import | `deepseek-account`, `llm-deepseek-account`, `ui-settings-account`, `ui-account-notifications`, `deepseek-chat-import` disabled | No Platform sign-in/profile calls, account UI, or DeepSeek chat import route. |
| DeepSeek request metadata | `session-log-deepseek` and `plugin-package-inventory-deepseek` disabled (with `enabled: false`) in base and `sdk-minimal`; `llm-deepseek` adapter stops sending `x-deepseek-harness-user-id` and `x-deepseek-harness-session-id` | No `dsh_session_log` upload, no subagent session-log headers, no `dsh_plugin_packages` inventory field, and no harness user/session IDs in DeepSeek API requests. |
| Hosted search providers | `web-search-deepseek` and `web-deepseek-api` disabled | No stock DeepSeek web-search/API provider traffic. `web-fetch-http` and the direct fetch tool remain available for URLs you explicitly fetch. |
| Session search index | `session-search-sqlite` uses `indexPath: ':memory:'` in base and web-app | Session search does not create the disposable on-disk cache index. |
| Desktop updates | Mandatory update policy embedding removed from `electron-builder-config.mjs`; desktop update coordinator is enabled with a false predicate and returns idle without contacting a feed | No mandatory policy in packaged manifests and no automatic/focus/resume/manual update-feed requests. The patch leaves the upstream publish/feed configuration in the packaging script, so a signed production build may still contain the stock feed URL in its packaging metadata, but the patched app does not query it. Unsigned builds do not embed an update feed. |

## Traffic that remains (by design)

This is a patch against unsolicited stock paths, not a network firewall.

- **Explicit model-provider traffic still goes to the provider you choose.**
  The stock API-key DeepSeek provider (`llm-deepseek-api-key`) and its
  `deepseek-auth` credential service remain available. Setting
  `DEEPSEEK_API_KEY` (or configuring an equivalent credential) enables normal
  requests to `api.deepseek.com`, including model discovery, model traffic,
  and image file uploads when you send images. Those requests still carry the
  normal API credential, the `deepseek-harness/...` User-Agent, and the
  `x-deepseek-harness-compact` marker on compaction calls.
- **Other configured providers remain untouched.** User-configured
  `llm-pi-ai` providers, custom endpoints, MCP servers, connectors and plugin
  installs work when you configure or invoke them.
- **Explicit tools and local features remain.** Direct HTTP(S) fetch, local
  files, shell/PTY tools, session export/download, and the local session store
  are unchanged.
- **Explicit user actions may still use the network.** Installing/updating a
  plugin through the plugin manager can contact npm or GitHub when you ask it
  to; MCP/connectors contact their configured servers; the fetch tool contacts
  the URLs you request.
- **Opt-in DeepSeek cloud bundles are not patched.** Experimental/optional
  bundles that you explicitly install or enable (for example speech/voice
  bundles using a DeepSeek cloud endpoint) are outside the shipped default
  profile patched here.

If you want zero DeepSeek traffic, do not configure `DEEPSEEK_API_KEY` or a
DeepSeek provider; use another provider or a custom endpoint instead.

## Requirements

- Git
- Upstream DeepSeek Harness source at `dsh-v0.4.0-rc.1`
  (`a27af8b2726eccfcbdbffc1c79b5100248bb81bc`)
- Upstream's Node/pnpm toolchain for building or running tests (the patch was
  tested with Node `v24.22.3` and pnpm `11.28.5`)

## Apply

```sh
git clone --branch dsh-v0.4.0-rc.1 https://github.com/deepseek-ai/deepseek-harness.git dsh
git clone https://github.com/tespio/dsh-nhc.git
./dsh-nhc/apply.sh dsh
```

Check without modifying the checkout:

```sh
./dsh-nhc/apply.sh --check dsh
```

The apply helper verifies the upstream commit by default and runs
`git apply --check` before applying. If your checkout is a clean tag checkout
with local commits on top, set `DSH_NHC_SKIP_REVISION_CHECK=1` and apply
manually with `git apply` at your own risk.

Then install/build using upstream's normal instructions, for example:

```sh
cd dsh
pnpm install --frozen-lockfile
```

## Verify

Static checks against an applied checkout:

```sh
./dsh-nhc/verify.sh dsh
```

The verifier checks the disabled rows/configuration, in-memory search-index
setting, removed request-ID headers, removed mandatory-policy embedding, and
disabled desktop update checks.

After `pnpm install`, run the focused upstream tests:

```sh
./dsh-nhc/verify.sh --tests dsh
```

Or explicitly:

```sh
cd dsh
./node_modules/.bin/vitest run \
  packages/bundle/base/tests/base.spec.ts \
  packages/bundle/web-app/tests/product-analytics.spec.ts \
  packages/bundle/sdk-minimal/tests/sdk-minimal.spec.ts \
  packages/llm/llm-deepseek/tests/adapter.spec.ts \
  packages/llm/llm-deepseek/tests/runtime.spec.ts \
  packages/llm/llm-deepseek/tests/loader-composition.spec.ts \
  apps/desktop/tests/installer-packaging.spec.ts \
  apps/desktop/tests/update-coordinator.spec.ts \
  apps/desktop/tests/update-schedule.spec.ts
```

## Scope notes

- The patch edits the **shipped profile bundle definitions**, not every
  telemetry implementation in the monorepo. Existing user profile/home/overlay
  patches can deliberately override row `disabled` values; remove such
  overrides (or use a clean DSH home) if you want the hardened defaults.
- The patch does not remove upstream package dependencies or test fixtures that
  mention DeepSeek endpoints; it disables the shipped activation paths and
  removes the stock request-identity headers and shipped telemetry endpoint.
- Upstream test expectations that asserted the old default-on behavior were
  updated to assert the hardened behavior.
