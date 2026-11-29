import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"

type ManifestEntry = {
  file: string
  imports?: string[]
  dynamicImports?: string[]
  css?: string[]
  assets?: string[]
}

const args = parseArgs({ args: Bun.argv.slice(2), options: { "dry-run": { type: "boolean" } } })
const desktop = process.cwd()
const builder = join(desktop, "script/dev-extension.ts")
const output = join(desktop, "out")
const installed = join(output, "renderer")
const entry = "sigma-agents/nexus-ui.html"
const installedEntry = join(installed, entry)

if (!existsSync(builder) || !existsSync(installedEntry)) {
  throw new Error("Run from packages/desktop in the checkout that built the running Nexus tab.")
}

const { prepareDevExtension } = await import(pathToFileURL(builder).href)
// A sibling of out/renderer preserves the relative paths in Vite's source maps.
const staged = mkdtempSync(join(output, ".nexus-renderer-"))
try {
  await prepareDevExtension("../desktop-tab", staged)

  const manifest: Record<string, ManifestEntry> = await Bun.file(join(staged, ".vite", "manifest.json")).json()
  const modules = new Set([entry])
  const assets = new Set<string>()
  for (const key of modules) {
    const module = manifest[key]
    if (!module) throw new Error("Missing renderer manifest entry " + key)

    for (const dependency of [...(module.imports ?? []), ...(module.dynamicImports ?? [])]) modules.add(dependency)
    for (const file of [module.file, ...(module.css ?? []), ...(module.assets ?? [])]) {
      if (!file.startsWith("assets/") || file.split("/").includes("..")) {
        throw new Error("Unexpected renderer asset path " + file)
      }
      assets.add(file)
    }
  }

  const missing = [...assets].filter((file) => {
    const source = join(staged, file)
    const destination = join(installed, file)
    if (!existsSync(source)) throw new Error("Missing staged renderer asset " + file)
    if (!existsSync(destination)) return true

    if (!readFileSync(destination).equals(readFileSync(source))) {
      throw new Error("The build would overwrite a different shared asset at " + file)
    }
    return false
  })

  const stagedEntry = join(staged, entry)
  const entryChanged = !readFileSync(stagedEntry).equals(readFileSync(installedEntry))
  if (args.values["dry-run"]) {
    console.log("Nexus renderer dry run", { module: manifest[entry].file, newAssets: missing.length, entryChanged })
  } else {
    for (const file of missing) {
      const destination = join(installed, file)
      mkdirSync(dirname(destination), { recursive: true })
      copyFileSync(join(staged, file), destination, constants.COPYFILE_EXCL)

      const map = file + ".map"
      if (existsSync(join(staged, map)) && !existsSync(join(installed, map))) {
        copyFileSync(join(staged, map), join(installed, map), constants.COPYFILE_EXCL)
      }
    }

    // The new HTML only becomes visible after the referenced assets are available.
    if (entryChanged) renameSync(stagedEntry, installedEntry)
    console.log("Nexus renderer ready", { module: manifest[entry].file, newAssets: missing.length, entryChanged })
  }
} finally {
  rmSync(staged, { recursive: true, force: true })
}
