import { cpSync, mkdirSync, readdirSync, statSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const srcDir = join(root, "src")
const distDir = join(root, "dist")

function copyNonTsAssets(currentDir) {
  for (const entry of readdirSync(currentDir)) {
    const sourcePath = join(currentDir, entry)
    const relativePath = relative(srcDir, sourcePath)
    const destPath = join(distDir, relativePath)
    const stat = statSync(sourcePath)
    if (stat.isDirectory()) {
      mkdirSync(destPath, { recursive: true })
      copyNonTsAssets(sourcePath)
    } else if (entry.endsWith(".mjs") || entry.endsWith(".json")) {
      mkdirSync(dirname(destPath), { recursive: true })
      cpSync(sourcePath, destPath)
    }
  }
}

copyNonTsAssets(srcDir)
