import type {
  AgentRunOptions,
  AgentRunStatus,
  AgentRunStatusEvent,
  Chat,
  ChatId,
  DebugRunLog,
  Message,
  Participant,
  ParticipantId,
} from '../../../shared/types'
import { PROVIDERS } from '../../../shared/providers'
import { buildAgentPrompt } from './prompt'
import { buildProviderCommand, TIMEOUT_MS, TRANSCRIPT_BUDGET_CHARS } from '../providers/providers'
import { runProcess, type RunningProcess } from '../providers/runProcess'
import { resolveCommand } from '../util/resolveCommand'
import { chatWorkspaceDir } from '../data/paths'
import { ensureDir } from '../util/fsUtil'
import { newId, nowIso } from '../util/ids'
import type { ChatStore } from '../store/chatStore'
import type { DebugLogStore } from '../debug/debugLogStore'

export const TRANSCRIPT_MESSAGE_LIMIT = 200

export class AgentService {
  private readonly running = new Map<string, { chatId: ChatId; proc: RunningProcess }>()

  constructor(
    private readonly opts: {
      chatsRoot: string
      chatStore: ChatStore
      debugLogStore: DebugLogStore
      onRunStatus: (evt: AgentRunStatusEvent) => void
    },
  ) {}

  /** Runs one agent against a fresh transcript and appends the reply. */
  async runAgent(chatId: ChatId, participantId: ParticipantId, runOpts: AgentRunOptions = {}): Promise<Message> {
    const messages = await this.opts.chatStore.listMessages(chatId, TRANSCRIPT_MESSAGE_LIMIT)
    const msg = await this.buildAgentMessage({ chatId, participantId, messagesSnapshot: messages, runOpts })
    await this.opts.chatStore.appendMessage(chatId, msg)
    return msg
  }

  cancelChat(chatId: ChatId): void {
    for (const [, r] of this.running) if (r.chatId === chatId) r.proc.cancel()
  }

  /** Runs the CLI and returns the reply as a message, without persisting it. */
  async buildAgentMessage(opts: {
    chatId: ChatId
    participantId: ParticipantId
    messagesSnapshot: Message[]
    runOpts: AgentRunOptions
  }): Promise<Message> {
    const { chatId, participantId, messagesSnapshot, runOpts } = opts
    const chat = await this.opts.chatStore.getChat(chatId)
    const participant = chat.participants.find((p) => p.id === participantId)
    if (!participant) throw new Error(`Unknown participant: ${participantId}`)

    const runId = newId('run')
    const cwd = await this.workingDir(chat, participant)
    const prompt = buildAgentPrompt({
      chat,
      participant,
      messages: messagesSnapshot,
      transcriptBudgetChars: TRANSCRIPT_BUDGET_CHARS[participant.type],
    })
    const cmd = buildProviderCommand(participant, prompt, cwd)
    const timeoutMs = TIMEOUT_MS[participant.access]
    const promptText = `${prompt.system}\n\n${prompt.user}`

    const log: DebugRunLog = {
      id: runId,
      chatId,
      participantId: participant.id,
      participantDisplayName: participant.displayName,
      provider: participant.type,
      trigger: runOpts.trigger ?? 'manual',
      tagSessionIndex: runOpts.tagSessionIndex,
      status: 'running',
      tsStart: nowIso(),
      command: cmd.command,
      args: cmd.args,
      cwd,
      timeoutMs,
      access: participant.access,
      promptLength: promptText.length,
      promptPreview: promptText.slice(0, 4000),
    }
    const publish = (status: AgentRunStatus) => {
      this.opts.debugLogStore.upsertRun(chatId, { ...log, status })
      this.opts.onRunStatus({ runId, chatId, participantId: participant.id, status, ts: nowIso() })
    }
    publish('running')

    let text = ''
    let status: AgentRunStatus = 'finished'
    let durationMs: number | undefined

    try {
      const resolved = await resolveCommand(cmd.command)
      if (!resolved) {
        throw new Error(`Command not found: ${cmd.command}. Is ${PROVIDERS[participant.type].label} installed and on PATH?`)
      }
      const proc = runProcess({
        file: resolved.file,
        args: [...resolved.argsPrefix, ...cmd.args],
        shell: resolved.shell,
        cwd,
        env: cmd.env,
        timeoutMs,
        stdin: cmd.stdin,
      })
      this.running.set(runId, { chatId, proc })
      const res = await proc.result.finally(() => this.running.delete(runId))

      durationMs = res.durationMs
      log.stdout = res.stdout
      log.stderr = res.stderr
      log.exitCode = res.exitCode
      log.timedOut = res.timedOut

      const parsed = cmd.parseOutput ? cmd.parseOutput(res.stdout) : res.stdout
      text = parsed.replace(/\r\n/g, '\n').trim()

      if (res.cancelled) {
        status = 'cancelled'
        log.error = 'Cancelled by user'
        text = text || '(cancelled)'
      } else if (res.timedOut) {
        status = 'timeout'
        log.error = `${PROVIDERS[participant.type].label} timed out after ${Math.round(timeoutMs / 1000)}s`
        text = text || log.error
      } else if ((res.exitCode ?? 0) !== 0 && !text) {
        status = 'error'
        log.error = `${PROVIDERS[participant.type].label} exited with code ${res.exitCode}`
        text = `${log.error}\n\n${res.stderr.trim().slice(-2000)}`.trim()
      } else if (!text) {
        status = 'error'
        log.error = 'Empty reply'
        text = `${PROVIDERS[participant.type].label} returned an empty reply.`
      }
    } catch (e) {
      status = 'error'
      log.error = e instanceof Error ? e.message : String(e)
      text = `Error running ${PROVIDERS[participant.type].label}: ${log.error}`
    }

    log.tsEnd = nowIso()
    publish(status)

    return {
      id: newId('m'),
      ts: nowIso(),
      authorKind: 'agent',
      authorId: participant.id,
      authorDisplayName: participant.displayName,
      text,
      meta: {
        trigger: runOpts.trigger ?? 'manual',
        triggeredByMessageId: runOpts.triggeredByMessageId,
        tagSessionIndex: runOpts.tagSessionIndex,
        provider: participant.type,
        model: participant.model || undefined,
        durationMs,
        error: status !== 'finished' || undefined,
      },
    }
  }

  private async workingDir(chat: Chat, participant: Participant): Promise<string> {
    const dir = participant.access === 'none' ? undefined : participant.workspaceDir || chat.workspaceDir
    const cwd = dir || chatWorkspaceDir(this.opts.chatsRoot, chat.id)
    await ensureDir(cwd)
    return cwd
  }
}
