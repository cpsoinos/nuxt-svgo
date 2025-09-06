import { existsSync, readdirSync, statSync, readFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { createResolver, useNuxt } from '@nuxt/kit'
import { extendServerRpc, onDevToolsInitialized } from '@nuxt/devtools-kit'
import { joinURL } from 'ufo'
import { optimize } from 'svgo'
import type { ClientFunctions, ServerFunctions, SvgIcon, IconsResponse } from './rpc-types'
import { defaultSvgoConfig, type ModuleOptions } from './module'

const RPC_NAMESPACE = 'nuxt-svgo-rpc'
const DEVTOOLS_UI_PATH = '/__nuxt-svgo-devtools'
const DEVTOOLS_UI_PORT = 3300

const IGNORED_DIRS = new Set(['node_modules', '.git', '.nuxt', 'dist'])

function scanSvgFiles(dir: string): string[] {
  let results: string[] = []
  let list: string[]
  try {
    list = readdirSync(dir)
  } catch {
    return results
  }
  for (const file of list) {
    if (file.startsWith('.') && IGNORED_DIRS.has(file)) continue
    const filePath = join(dir, file)
    const stat = statSync(filePath)
    if (stat.isDirectory()) {
      if (!IGNORED_DIRS.has(file) && !file.startsWith('.')) {
        results = results.concat(scanSvgFiles(filePath))
      }
    } else if (stat.isFile() && file.endsWith('.svg')) {
      results.push(filePath)
    }
  }
  return results
}

/**
 * Mirrors `scule`'s `pascalCase` (the same one Nuxt uses to derive component
 * names from file paths) without adding it as a direct dependency.
 */
const CASE_SPLIT_RE = /[-_./\\]+|(?<=[a-z0-9])(?=[A-Z])/

function pascalCase(input: string): string {
  return input
    .split(CASE_SPLIT_RE)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join('')
}

/**
 * Derives the component name the same way Nuxt's components scanner does:
 * `pascalCase(prefix + relative directory segments + file name)`.
 * Nested files therefore get their directory in the name
 * (`assets/icons/sub/homeid.svg` -> `SvgoSubHomeid`), which keeps
 * same-basename files in different directories distinct.
 */
function getComponentName(iconPath: string, filePath: string, prefix: string): string {
  const segments = relative(iconPath, filePath).split(sep)
  let base = segments.pop()!.replace(/\.svg$/, '')
  // Nuxt: an `index` file takes the name of its directory chain, not "Index"
  if (base.toLowerCase() === 'index') base = ''
  return pascalCase([prefix, ...segments, base].filter(Boolean).join('-'))
}

/**
 * Collects all SVG icons from the configured icon paths and runs them
 * through SVGO to report the optimization impact in the DevTools UI.
 */
function collectSvgIcons(options: ModuleOptions, iconPaths: string[]): SvgIcon[] {
  const allIcons: SvgIcon[] = []
  const seenDirs = new Set<string>()

  for (const iconPath of iconPaths) {
    if (!existsSync(iconPath) || seenDirs.has(iconPath)) continue
    seenDirs.add(iconPath)

    for (const path of scanSvgFiles(iconPath)) {
      // Display/search name includes the sub directory, e.g. `sub/homeid`
      const name = relative(iconPath, path)
        .split(sep)
        .join('/')
        .replace(/\.svg$/, '')
      const content = readFileSync(path, 'utf-8')
      const optimizedContent = optimize(content, {
        ...(options.svgoConfig || defaultSvgoConfig),
        path,
      }).data
      allIcons.push({
        componentName: getComponentName(iconPath, path, options.componentPrefix || ''),
        path,
        content: optimizedContent,
        name,
        unoptimizedSize: Buffer.byteLength(content, 'utf8'),
        optimizedSize: Buffer.byteLength(optimizedContent, 'utf8'),
      })
    }
  }

  return allIcons.sort((a, b) => a.componentName.localeCompare(b.componentName))
}

export const setupDevtools = (options: ModuleOptions, iconPaths: string[]) => {
  const nuxt = useNuxt()
  const { resolve } = createResolver(import.meta.url)

  // The client is pre-generated into `dist/client` when the module is packed
  // (`nuxt-module-build build` + `pnpm client:build`). During development the
  // module is loaded as a stub from `src/`, so also check the repo-level
  // `dist/client` produced by `pnpm client:build`.
  const clientPath = [resolve('./client'), resolve('../dist/client')].find((path) =>
    existsSync(path),
  )

  if (clientPath) {
    nuxt.hook('vite:serverCreated', async (server) => {
      const { default: sirv } = await import('sirv')
      // `dev: true` re-scans the directory on every request: the panel client is
      // rebuilt independently of the dev server (`pnpm client:build`), and a
      // production-mode sirv caches the file list at startup, so freshly built
      // chunks would 404 until the Nuxt server restarts.
      server.middlewares.use(DEVTOOLS_UI_PATH, sirv(clientPath, { dev: true, single: true }))
    })
  } else {
    nuxt.hook('vite:extendConfig', (config) => {
      config.server = config.server || {}
      config.server.proxy = config.server.proxy || {}
      config.server.proxy[DEVTOOLS_UI_PATH] = {
        target: `http://localhost:${DEVTOOLS_UI_PORT}${DEVTOOLS_UI_PATH}`,
        changeOrigin: true,
        followRedirects: true,
        rewrite: (path) => path.replace(DEVTOOLS_UI_PATH, ''),
      }
      console.info(
        '[nuxt-svgo] No pre-built devtools client found. Run `pnpm client:build` (static) or `pnpm client:dev` (live reload on port 3300) to enable the SVG Icons tab.',
      )
    })
  }

  // Register the custom DevTools tab
  nuxt.hook('devtools:customTabs', (tabs) => {
    tabs.push({
      name: 'nuxt-svgo',
      title: 'SVG Icons',
      icon: 'carbon:svg',
      view: {
        type: 'iframe',
        src: joinURL(nuxt.options.app.baseURL || '/', DEVTOOLS_UI_PATH),
      },
    })
  })

  // Register the RPC functions used by the DevTools UI
  onDevToolsInitialized(() => {
    extendServerRpc<ClientFunctions, ServerFunctions>(RPC_NAMESPACE, {
      // Get a specific icon by component name
      getIcon(componentName: string): Promise<SvgIcon | null> {
        const icon = collectSvgIcons(options, iconPaths).find(
          (i) => i.componentName === componentName,
        )
        return Promise.resolve(icon || null)
      },

      // List all icons
      listIcons(): Promise<IconsResponse> {
        return Promise.resolve({
          componentPrefix: options.componentPrefix || 'svgo',
          icons: collectSvgIcons(options, iconPaths),
        })
      },
    })
  })
}
