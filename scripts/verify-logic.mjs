/**
 * Logic + bank verification for Bollywood Jeopardy.
 * Run: node scripts/verify-logic.mjs
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { transformSync } from 'esbuild'

const require = createRequire(import.meta.url)

// Lightweight TS loader via esbuild if available; else transpile manually with strip types is hard.
// Prefer dynamic import after building with vite/tsc. Fallback: use tsx-like transform.

async function loadTs(relPath) {
  const src = readFileSync(relPath, 'utf8')
  let code
  try {
    const esbuild = await import('esbuild')
    code = esbuild.transformSync(src, {
      loader: 'ts',
      format: 'esm',
      target: 'es2022',
    }).code
  } catch {
    // no esbuild — strip simple type-only bits is unsafe; fail clearly
    throw new Error('esbuild required for scripts/verify-logic.mjs')
  }
  const dir = '.tmp-verify'
  mkdirSync(dir, { recursive: true })
  const out = `${dir}/${relPath.replaceAll('/', '__').replace(/\.ts$/, '.mjs')}`
  // rewrite relative imports .ts -> .mjs path mapping is complex; instead bundle
  return { code, out }
}

async function bundleEntry(entry) {
  const esbuild = await import('esbuild')
  const result = await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
    target: 'es2022',
    // stub sessionStorage for recentClues
    banner: {
      js: `
        const __mem = new Map();
        globalThis.sessionStorage = {
          getItem: (k) => (__mem.has(k) ? __mem.get(k) : null),
          setItem: (k, v) => { __mem.set(k, String(v)); },
          removeItem: (k) => { __mem.delete(k); },
          clear: () => { __mem.clear(); },
        };
      `,
    },
  })
  const code = result.outputFiles[0].text
  const dir = '.tmp-verify'
  mkdirSync(dir, { recursive: true })
  const out = `${dir}/bundle.mjs`
  writeFileSync(out, code)
  return pathToFileURL(out).href
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg)
}

function halfPoints(v) {
  return Math.floor(v / 2)
}

async function main() {
  const url = await bundleEntry('scripts/verify-entry.ts')
  const mod = await import(url)
  mod.run()
  try {
    rmSync('.tmp-verify', { recursive: true, force: true })
  } catch {}
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
