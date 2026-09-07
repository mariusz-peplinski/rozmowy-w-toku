import fs from 'node:fs/promises'
import path from 'node:path'

export async function pathExists(p: string): Promise<boolean> {
  try {
    await fs.access(p)
    return true
  } catch {
    return false
  }
}

export async function ensureDir(dirPath: string): Promise<void> {
  await fs.mkdir(dirPath, { recursive: true })
}

export async function readJsonFile<T>(filePath: string): Promise<T> {
  return JSON.parse(await fs.readFile(filePath, 'utf8')) as T
}

/** Write to a temp file in the same directory, then rename: readers never see a half-written file. */
export async function writeTextFileAtomic(filePath: string, raw: string): Promise<void> {
  const tmp = path.join(path.dirname(filePath), `.${path.basename(filePath)}.tmp-${process.pid}-${Date.now()}`)
  await fs.writeFile(tmp, raw, 'utf8')
  await fs.rename(tmp, filePath)
}

export function writeJsonFileAtomic(filePath: string, data: unknown): Promise<void> {
  return writeTextFileAtomic(filePath, JSON.stringify(data, null, 2) + '\n')
}

export async function appendJsonlLine(filePath: string, line: unknown): Promise<void> {
  await fs.appendFile(filePath, JSON.stringify(line) + '\n', 'utf8')
}

export async function readJsonlFile<T>(filePath: string): Promise<T[]> {
  const raw = await fs.readFile(filePath, 'utf8')
  return raw.split('\n').filter(Boolean).map((line) => JSON.parse(line) as T)
}
