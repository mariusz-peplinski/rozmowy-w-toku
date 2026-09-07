import fs from 'node:fs/promises'
import path from 'node:path'

export interface ResolvedCommand {
  /** Executable to spawn (absolute path, or bare name when PATH lookup is left to the OS). */
  file: string
  /** Arguments to prepend before the CLI's own arguments (e.g. a JS entrypoint for `node`). */
  argsPrefix: string[]
  /** Set when the .cmd shim could not be unwrapped and cmd.exe has to run it. */
  shell: boolean
}

const isWin = process.platform === 'win32'

async function isFile(p: string): Promise<boolean> {
  try {
    return (await fs.stat(p)).isFile()
  } catch {
    return false
  }
}

function pathDirs(): string[] {
  return (process.env.PATH ?? '').split(path.delimiter).filter(Boolean)
}

/**
 * Finds `name` on PATH. On Windows prefers a real .exe; npm-style .cmd shims are unwrapped so the
 * underlying node script / binary is spawned directly (no cmd.exe quoting problems, proper kill()).
 */
export async function resolveCommand(name: string): Promise<ResolvedCommand | null> {
  if (!isWin) {
    for (const dir of pathDirs()) {
      if (await isFile(path.join(dir, name))) return { file: path.join(dir, name), argsPrefix: [], shell: false }
    }
    return null
  }

  for (const dir of pathDirs()) {
    const exe = path.join(dir, `${name}.exe`)
    if (await isFile(exe)) return { file: exe, argsPrefix: [], shell: false }
    const cmd = path.join(dir, `${name}.cmd`)
    if (await isFile(cmd)) return unwrapCmdShim(cmd)
  }
  return null
}

async function unwrapCmdShim(cmdFile: string): Promise<ResolvedCommand> {
  const dir = path.dirname(cmdFile)
  const body = await fs.readFile(cmdFile, 'utf8').catch(() => '')

  const js = body.match(/"%dp0%\\([^"]+\.[cm]?js)"/i)
  if (js) {
    const script = path.join(dir, js[1]!)
    const localNode = path.join(dir, 'node.exe')
    const node = (await isFile(localNode)) ? localNode : await findNodeExe()
    if (node) return { file: node, argsPrefix: [script], shell: false }
  }

  const exe = body.match(/"%dp0%\\([^"]+\.exe)"/i)
  if (exe) return { file: path.join(dir, exe[1]!), argsPrefix: [], shell: false }

  return { file: cmdFile, argsPrefix: [], shell: true }
}

async function findNodeExe(): Promise<string | null> {
  for (const dir of pathDirs()) {
    const p = path.join(dir, 'node.exe')
    if (await isFile(p)) return p
  }
  return null
}
