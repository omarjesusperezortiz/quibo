import { formatComputerName } from './QuiboTopBar'
import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { CheckSquare, Zap } from 'lucide-react'
import type {
  QuiboEngineTicket,
  QuiboMachineHealth
} from '../../../../shared/quibo/control-room-types'
import type {
  QuiboAutomationSummary,
  QuiboClaudeLimits,
  QuiboComputerOption,
  QuiboSectionId,
  QuiboSprintCounts
} from './quibo-shell-types'

function HealthBar({
  label,
  value,
  percent
}: {
  label: string
  value: string
  percent: number
}): React.JSX.Element {
  const clamped = Math.max(0, Math.min(100, percent))
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-[#a1a1aa]">{label}</span>
        <span className="font-mono text-[11.5px] text-[#ececef]">{value}</span>
      </div>
      <div className="h-[5px] w-full overflow-hidden rounded-full bg-[#1c1c20]">
        <div
          className="h-full rounded-full bg-[#a1a1aa] transition-all"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  )
}

export function ControlRoomBottomCards({
  tickets,
  sprintCounts,
  notionConnected,
  automations,
  health,
  claudeLimits,
  activeComputer,
  onNavigate
}: {
  tickets: readonly QuiboEngineTicket[]
  sprintCounts?: QuiboSprintCounts | null
  notionConnected: boolean
  automations: readonly QuiboAutomationSummary[]
  health: QuiboMachineHealth | null
  claudeLimits: QuiboClaudeLimits
  activeComputer: QuiboComputerOption
  onNavigate: (section: QuiboSectionId) => void
}): React.JSX.Element {
  const t = useTranslate()
  const inProgressCount =
    sprintCounts?.inProgress ??
    tickets.filter((t) => t.status === 'running' || t.status === 'stopping').length
  const reviewCount =
    sprintCounts?.review ??
    tickets.filter((t) => t.status === 'needs-approval' || t.status === 'needs-owner').length
  const notStartedCount =
    sprintCounts?.notStarted ??
    tickets.filter((t) => t.status === 'open' || t.status === 'waiting').length
  const doneCount = sprintCounts?.done ?? tickets.filter((t) => t.status === 'done').length
  const totalTasks = sprintCounts?.total ?? tickets.length
  const pct = (n: number): string =>
    totalTasks > 0 ? `${Math.round((n / totalTasks) * 100)}%` : '0%'

  return (
    <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-3">
      <section className="flex flex-col rounded-[10px] border border-[#232327] bg-[#131316] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ececef]">
            <CheckSquare className="size-3.5 text-[#a1a1aa]" />
            <span>{t('auto.components.QuiboShell.sprintTasks', 'Sprint tasks')}</span>
            <span className="rounded-full border border-[#232327] bg-[#1c1c20] px-2 py-0.5 font-mono text-[11px] font-normal text-[#a1a1aa]">
              {t('auto.components.QuiboShell.totalCount', '{{value0}} total', {
                value0: totalTasks
              })}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('tasks')}
            className="text-[11.5px] text-[#6e6e77] transition-colors hover:text-[#ececef]"
          >
            {t('auto.components.QuiboShell.openBoardArrow', 'Open board →')}
          </button>
        </div>

        <div className="mb-3.5 flex h-[7px] w-full gap-0.5 overflow-hidden rounded-full bg-[#1c1c20]">
          <div className="h-full bg-[#f59e0b]" style={{ width: pct(inProgressCount) }} />
          <div className="h-full bg-[#a1a1aa]" style={{ width: pct(reviewCount) }} />
          <div className="h-full bg-[#52525b]" style={{ width: pct(notStartedCount) }} />
          <div className="h-full bg-[#ececef]" style={{ width: pct(doneCount) }} />
        </div>

        <div className="flex flex-col gap-2 text-[12.5px]">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[#a1a1aa]">
              <span className="size-1.5 rounded-full bg-[#f59e0b]" />{' '}
              {t('auto.components.QuiboShell.inProgress', 'In progress')}
            </span>
            <span className="font-mono font-semibold text-[#ececef]">{inProgressCount}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[#a1a1aa]">
              <span className="size-1.5 rounded-full bg-[#a1a1aa]" />{' '}
              {t('auto.components.QuiboShell.needsReview', 'Needs review')}
            </span>
            <span className="font-mono font-semibold text-[#ececef]">{reviewCount}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[#a1a1aa]">
              <span className="size-1.5 rounded-full bg-[#71717a]" />{' '}
              {t('auto.components.QuiboShell.notStarted', 'Not started')}
            </span>
            <span className="font-mono font-semibold text-[#ececef]">{notStartedCount}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-[#a1a1aa]">
              <span className="size-1.5 rounded-full bg-[#34d399]" />{' '}
              {t('auto.components.QuiboShell.done', 'Done')}
            </span>
            <span className="font-mono font-semibold text-[#ececef]">{doneCount}</span>
          </div>
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-[#1c1c20] pt-3 text-[11px] text-[#6e6e77]">
          <span>
            {notionConnected
              ? t('auto.components.QuiboShell.sourceNotionEngine', 'Source: Notion + Engine')
              : t('auto.components.QuiboShell.sourceQuiboEngine', 'Source: Quibo Engine')}
          </span>
          <span className="font-mono">
            {t('auto.components.QuiboShell.openCount', '{{value0}} open', {
              value0: totalTasks - doneCount
            })}
          </span>
        </div>
      </section>

      <section className="flex flex-col rounded-[10px] border border-[#232327] bg-[#131316] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ececef]">
            <Zap className="size-3.5 text-[#a1a1aa]" />
            <span>{t('auto.components.QuiboShell.recentAutomations', 'Recent automations')}</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('automations')}
            className="text-[11.5px] text-[#6e6e77] transition-colors hover:text-[#ececef]"
          >
            {t('auto.components.QuiboShell.configureArrow', 'Configure →')}
          </button>
        </div>

        <div className="flex flex-1 flex-col gap-2">
          {automations.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-[#1c1c20] bg-[#101012] p-5 text-center text-[12px] text-[#6e6e77]">
              {t(
                'auto.components.QuiboShell.noScheduledAutomations',
                'No scheduled automations on this computer yet.'
              )}
            </div>
          ) : (
            automations.slice(0, 4).map((auto) => (
              <div
                key={auto.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-[#1c1c20] bg-[#101012] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-[12.5px] font-medium text-[#ececef]">
                    {auto.name}
                  </div>
                  <div className="truncate text-[11px] text-[#6e6e77]">{auto.subtitle}</div>
                </div>
                <span
                  className={
                    auto.active
                      ? 'size-1.5 shrink-0 rounded-full bg-[#34d399]'
                      : 'size-1.5 shrink-0 rounded-full bg-[#71717a]'
                  }
                />
              </div>
            ))
          )}
        </div>
      </section>

      <section className="flex flex-col rounded-[10px] border border-[#232327] bg-[#131316] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[#ececef]">
            <span className="size-[7px] rounded-full bg-[#34d399]" />
            <span>
              {t('auto.components.QuiboShell.machineHealthHost', 'Machine health · {{value0}}', {
                value0: health?.hostname
                  ? formatComputerName(health.hostname)
                  : activeComputer.label
              })}
            </span>
          </div>
          {health?.address ? (
            <span className="font-mono text-[11px] text-[#6e6e77]">{health.address}</span>
          ) : null}
        </div>

        <div className="flex flex-col gap-3">
          <HealthBar
            label={t('auto.components.QuiboShell.cpu', 'CPU')}
            value={
              health?.loadAvg1m !== undefined
                ? t(
                    'auto.components.QuiboShell.cpuLoadValue',
                    '{{value0}}% · load {{value1}} / {{value2}} / {{value3}}',
                    {
                      value0: health.cpuPercent,
                      value1: health.loadAvg1m.toFixed(2),
                      value2: (health.loadAvg5m ?? 0).toFixed(2),
                      value3: (health.loadAvg15m ?? 0).toFixed(2)
                    }
                  )
                : `${health?.cpuPercent ?? 0}%`
            }
            percent={health?.cpuPercent ?? 0}
          />
          <HealthBar
            label={t('auto.components.QuiboShell.memory', 'Memory')}
            value={
              health
                ? t(
                    'auto.components.QuiboShell.memoryValue',
                    '{{value0}} / {{value1}} GB · {{value2}}% free',
                    {
                      value0: health.memoryUsedGb.toFixed(1),
                      value1: health.memoryTotalGb.toFixed(0),
                      value2: health.memoryFreePercent
                    }
                  )
                : t('auto.components.QuiboShell.reading', 'Reading…')
            }
            percent={health ? 100 - health.memoryFreePercent : 0}
          />
          {health &&
          (health.diskFreeGb !== undefined ||
            health.swapTotalGb !== undefined ||
            health.uptimeSeconds !== undefined) ? (
            <div className="grid grid-cols-3 gap-2 pt-0.5 font-mono text-[11px]">
              <div className="rounded-md border border-[#1f1f24] bg-[#0f0f12] px-2.5 py-1.5">
                <div className="text-[10px] tracking-[0.04em] text-[#6e6e77] uppercase">
                  {t('auto.components.QuiboShell.disk', 'Disk')}
                </div>
                <div className="mt-0.5 font-medium text-[#ececef]">
                  {health.diskFreeGb !== undefined
                    ? t('auto.components.QuiboShell.diskFreeValue', '{{value0}} GB free', {
                        value0: health.diskFreeGb.toFixed(0)
                      })
                    : '—'}
                </div>
              </div>
              <div className="rounded-md border border-[#1f1f24] bg-[#0f0f12] px-2.5 py-1.5">
                <div className="text-[10px] tracking-[0.04em] text-[#6e6e77] uppercase">
                  {t('auto.components.QuiboShell.swap', 'Swap')}
                </div>
                <div className="mt-0.5 font-medium text-[#ececef]">
                  {health.swapTotalGb !== undefined
                    ? t('auto.components.QuiboShell.swapValue', '{{value0}} / {{value1}} GB', {
                        value0: (health.swapUsedGb ?? 0).toFixed(1),
                        value1: health.swapTotalGb.toFixed(1)
                      })
                    : '—'}
                </div>
              </div>
              <div className="rounded-md border border-[#1f1f24] bg-[#0f0f12] px-2.5 py-1.5">
                <div className="text-[10px] tracking-[0.04em] text-[#6e6e77] uppercase">
                  {t('auto.components.QuiboShell.uptime', 'Uptime')}
                </div>
                <div className="mt-0.5 font-medium text-[#ececef]">
                  {health.uptimeSeconds !== undefined
                    ? t('auto.components.QuiboShell.uptimeValue', '{{value0}}d {{value1}}h', {
                        value0: Math.floor(health.uptimeSeconds / 86400),
                        value1: Math.floor((health.uptimeSeconds % 86400) / 3600)
                      })
                    : '—'}
                </div>
              </div>
            </div>
          ) : null}
          {health?.topProcesses && health.topProcesses.length > 0 ? (
            <div className="border-t border-[#1c1c20] pt-2.5 font-mono text-[11px]">
              <div className="mb-1 text-[10px] tracking-[0.05em] text-[#6e6e77] uppercase">
                {t('auto.components.QuiboShell.topCpu', 'Top CPU')}
              </div>
              <div className="flex flex-col gap-1">
                {health.topProcesses.slice(0, 3).map((proc) => (
                  <div key={proc.pid} className="flex items-center justify-between text-[#a1a1aa]">
                    <span className="truncate pr-2">{proc.command}</span>
                    <span className="shrink-0 text-[#ececef]">{proc.cpuPercent.toFixed(1)}%</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          {claudeLimits.fiveHourPercent !== null ? (
            <HealthBar
              label={t('auto.components.QuiboShell.claudeFiveHourLimit', 'Claude 5h limit')}
              value={
                claudeLimits.fiveHourReset
                  ? `${claudeLimits.fiveHourPercent}% · ${claudeLimits.fiveHourReset}`
                  : `${claudeLimits.fiveHourPercent}%`
              }
              percent={claudeLimits.fiveHourPercent}
            />
          ) : null}
          {claudeLimits.weeklyPercent !== null ? (
            <HealthBar
              label={t('auto.components.QuiboShell.claudeWeeklyLimit', 'Claude weekly limit')}
              value={
                claudeLimits.weeklyReset
                  ? `${claudeLimits.weeklyPercent}% · ${claudeLimits.weeklyReset}`
                  : `${claudeLimits.weeklyPercent}%`
              }
              percent={claudeLimits.weeklyPercent}
            />
          ) : null}
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-[#1c1c20] pt-3 font-mono text-[11px] text-[#6e6e77]">
          <span>
            {t(
              'auto.components.QuiboShell.workersSlots',
              'Workers: {{value0}} / {{value1}} slots',
              {
                value0: health?.workerSlotsActive ?? 0,
                value1: health?.workerSlotsMax ?? 5
              }
            )}
          </span>
          <span>
            {health?.engineOnline
              ? t('auto.components.QuiboShell.engineOnline', 'Engine online')
              : t('auto.components.QuiboShell.engineOffline', 'Engine offline')}
          </span>
        </div>
      </section>
    </div>
  )
}
