#!/usr/bin/env node
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const repo = resolve(process.argv[2] ?? '')
if (!process.argv[2]) {
  console.error('usage: node verify.mjs <patched-upstream-checkout>')
  process.exit(2)
}

let failures = 0

function read(relativePath) {
  try {
    return readFileSync(join(repo, relativePath), 'utf8')
  } catch (error) {
    failures += 1
    console.error(`FAIL read ${relativePath}: ${error instanceof Error ? error.message : String(error)}`)
    return ''
  }
}

function check(condition, message) {
  if (condition) console.log(`ok   ${message}`)
  else {
    failures += 1
    console.error(`FAIL ${message}`)
  }
}

function rowBlock(text, id) {
  const lines = text.split(/\r?\n/u)
  const start = lines.findIndex(line => new RegExp(`^\\s*- id: ${id}\\s*$`, 'u').test(line))
  if (start < 0) return undefined
  const indent = lines[start].match(/^\s*/u)?.[0].length ?? 0
  const block = []
  for (let i = start; i < lines.length; i += 1) {
    if (i > start) {
      const line = lines[i]
      const match = line.match(/^(\s*)-\s/u)
      if (match !== null && match[1].length <= indent) break
    }
    block.push(lines[i])
  }
  return block.join('\n')
}

function expectDisabledRow(file, id, extra = []) {
  const text = read(file)
  const block = rowBlock(text, id)
  check(block !== undefined, `${file}: row ${id} exists`)
  if (block === undefined) return
  check(/^\s*disabled:\s*true\s*$/mu.test(block), `${file}: ${id} disabled: true`)
  for (const [label, pattern] of extra) {
    check(pattern.test(block), `${file}: ${id} ${label}`)
  }
}

function expectRow(file, id, assertions) {
  const text = read(file)
  const block = rowBlock(text, id)
  check(block !== undefined, `${file}: row ${id} exists`)
  if (block === undefined) return
  for (const [label, pattern] of assertions) {
    check(pattern.test(block), `${file}: ${id} ${label}`)
  }
}

const base = 'packages/bundle/base/cordis.patch.yml'
const webApp = 'packages/bundle/web-app/cordis.patch.yml'
const desktopHost = 'apps/desktop-host/cordis.patch.yml'
const sdkMinimal = 'packages/bundle/sdk-minimal/cordis.patch.yml'

expectDisabledRow(base, 'session-log-deepseek', [['config enabled: false', /^\s*enabled:\s*false\s*$/mu]])
expectDisabledRow(base, 'plugin-package-inventory-deepseek', [['config enabled: false', /^\s*enabled:\s*false\s*$/mu]])
expectDisabledRow(base, 'deepseek-account')
expectDisabledRow(base, 'llm-deepseek-account')
expectDisabledRow(base, 'session-telemetry-otel', [['mode DISABLED', /^\s*mode:\s*DISABLED\s*$/mu]])
expectDisabledRow(base, 'command-feedback')
expectDisabledRow(base, 'web-search-deepseek')
expectDisabledRow(base, 'web-deepseek-api')
expectRow(base, 'session-search-sqlite', [['in-memory indexPath', /^\s*indexPath:\s*['"]?:memory:['"]?\s*$/mu]])
check(!read(base).includes('deepseeksvc.com'), `${base}: stock telemetry collector URL removed`)
const baseText = read(base)
for (const id of ['deepseek-auth', 'llm-deepseek']) {
  const block = rowBlock(baseText, id)
  check(block !== undefined && !/^\s*disabled:\s*true\s*$/mu.test(block), `${base}: ${id} remains available for explicit API-key use`)
}

expectDisabledRow(webApp, 'desktop-product-telemetry')
expectDisabledRow(webApp, 'product-analytics', [['config enabled: false', /^\s*enabled:\s*false\s*$/mu]])
expectDisabledRow(webApp, 'message-feedback')
expectDisabledRow(webApp, 'ui-message-feedback')
expectDisabledRow(webApp, 'ui-settings-account')
expectDisabledRow(webApp, 'ui-account-notifications')
expectDisabledRow(webApp, 'ui-settings-session-log')
expectDisabledRow(webApp, 'deepseek-chat-import')
expectRow(webApp, 'session-search-sqlite', [['in-memory indexPath', /^\s*indexPath:\s*['"]?:memory:['"]?\s*$/mu]])
expectDisabledRow(desktopHost, 'remote-config')
expectDisabledRow(sdkMinimal, 'session-log-deepseek', [['config enabled: false', /^\s*enabled:\s*false\s*$/mu]])
expectDisabledRow(sdkMinimal, 'plugin-package-inventory-deepseek', [['config enabled: false', /^\s*enabled:\s*false\s*$/mu]])

const adapter = read('packages/llm/llm-deepseek/src/adapter.ts')
check(!adapter.includes("'x-deepseek-harness-user-id'"), 'llm-deepseek adapter: user-id header removed')
check(!adapter.includes("'x-deepseek-harness-session-id'"), 'llm-deepseek adapter: session-id header removed')

const builder = read('apps/desktop/scripts/electron-builder-config.mjs')
check(!builder.includes('dshMandatoryUpdatePolicy'), 'electron-builder config: mandatory update policy embedding removed')
check(!builder.includes('resolveDesktopPolicyEnvironment'), 'electron-builder config: mandatory policy environment resolver removed')

const main = read('apps/desktop/src/main.ts')
check(main.includes('undefined, () => false, undefined,'), 'desktop main: updater enabled predicate is false')
const coordinator = read('apps/desktop/src/update-coordinator.ts')
check(coordinator.includes('if (!this.enabled()) return this.current'), 'desktop update coordinator: disabled checks return idle without contacting feed')

if (failures > 0) {
  console.error(`\n${failures} verification check(s) failed`)
  process.exit(1)
}
console.log('\nall dsh-nhc verification checks passed')
