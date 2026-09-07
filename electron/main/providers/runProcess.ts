import { spawn } from 'node:child_process'

export interface RunProcessResult {
  stdout: string
  stderr: string
  exitCode: number | null
  timedOut: boolean
  cancelled: boolean
  durationMs: number
}

export interface RunningProcess {
  result: Promise<RunProcessResult>
  cancel(): void
}

function quoteForCmd(arg: string): string {
  if (arg === '' || /[\s"&|<>^%]/.test(arg)) return `"${arg.replace(/"/g, '\\"')}"`
  return arg
}

export function runProcess(opts: {
  file: string
  args: string[]
  cwd: string
  shell?: boolean
  env?: NodeJS.ProcessEnv
  timeoutMs: number
  stdin?: string
}): RunningProcess {
  const { file, cwd, env, timeoutMs, stdin, shell = false } = opts
  const args = shell ? opts.args.map(quoteForCmd) : opts.args
  const startedAt = Date.now()

  const child = spawn(file, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['pipe', 'pipe', 'pipe'],
    shell,
    windowsHide: true,
  })

  let stdout = ''
  let stderr = ''
  let timedOut = false
  let cancelled = false

  const kill = () => {
    if (process.platform === 'win32' && child.pid) {
      // child.kill() only kills the direct child; CLIs spawn helpers, so take the whole tree.
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', () => undefined)
    } else {
      child.kill('SIGTERM')
      setTimeout(() => child.kill('SIGKILL'), 1500).unref()
    }
  }

  const timer = setTimeout(() => {
    timedOut = true
    kill()
  }, timeoutMs)

  const result = new Promise<RunProcessResult>((resolve, reject) => {
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    child.stdout.on('data', (chunk: string) => (stdout += chunk))
    child.stderr.on('data', (chunk: string) => (stderr += chunk))

    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (exitCode) => {
      clearTimeout(timer)
      resolve({ stdout, stderr, exitCode, timedOut, cancelled, durationMs: Date.now() - startedAt })
    })

    child.stdin.on('error', () => undefined)
    if (stdin) child.stdin.write(stdin)
    child.stdin.end()
  })

  return {
    result,
    cancel: () => {
      cancelled = true
      kill()
    },
  }
}
