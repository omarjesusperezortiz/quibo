import type React from 'react'
import type { QuiboMachineHealth } from '../../../../shared/quibo/control-room-types'
import { useTranslate } from '@/i18n/use-translate'
import { formatComputerName } from './QuiboTopBar'
import type { QuiboClaudeLimits, QuiboComputerOption, QuiboSectionId } from './quibo-shell-types'

type QuiboStatusBarProps = {
  activeComputer: QuiboComputerOption
  health: QuiboMachineHealth | null
  claudeLimits: QuiboClaudeLimits
  runningAgentsCount: number
  onNavigate: (section: QuiboSectionId) => void
  onOpenAccounts: () => void
  onRefresh: () => void
}

export function QuiboStatusBar({
  activeComputer,
  health,
  claudeLimits,
  runningAgentsCount,
  onNavigate,
  onOpenAccounts,
  onRefresh
}: QuiboStatusBarProps): React.JSX.Element {
  const t = useTranslate()
  const hostName = formatComputerName(health?.hostname || activeComputer.label)
  const hostAddr = health?.address || activeComputer.address
  const hostText = hostAddr && hostAddr !== hostName ? `${hostName} · ${hostAddr}` : hostName
  const btnCls =
    'inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 transition-colors hover:bg-[#1c1c20] hover:text-[#ececef]'
  return (
    <footer
      data-quibo-status-bar=""
      className="flex h-[26px] shrink-0 items-center justify-between border-t border-[#232327] bg-[#101012] px-2 font-mono text-[11px] text-[#6e6e77] select-none"
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            onNavigate('home')
            onRefresh()
          }}
          title={t(
            'auto.components.QuiboShell.openMachineHealthRefresh',
            'Open machine health & refresh'
          )}
          className={btnCls}
        >
          <span>
            {t('auto.components.QuiboShell.used', 'Used')}{' '}
            <strong className="font-medium text-[#a1a1aa]">{health?.cpuPercent ?? 0}%</strong>{' '}
            {t('auto.components.QuiboShell.cpu', 'CPU')}
          </span>
        </button>
        {claudeLimits.fiveHourPercent !== null ? (
          <button
            type="button"
            onClick={onOpenAccounts}
            title={t(
              'auto.components.QuiboShell.openAiProviderAccounts',
              'Open AI Provider Accounts'
            )}
            className={btnCls}
          >
            <span className="size-1.5 rounded-full bg-[#34d399]" />
            <strong className="font-medium text-[#a1a1aa]">
              {claudeLimits.fiveHourPercent}%
            </strong>{' '}
            {t('auto.components.QuiboShell.fiveHourShort', '5h')}
            {claudeLimits.weeklyPercent !== null
              ? t('auto.components.QuiboShell.weeklyPercentSuffix', ' · {{value0}}% 7d', {
                  value0: claudeLimits.weeklyPercent
                })
              : ''}
          </button>
        ) : null}
        <span className="text-[#232327]">|</span>
        <button
          type="button"
          onClick={() => onNavigate('home')}
          title={t('auto.components.QuiboShell.viewHostOverview', 'View host overview')}
          className={btnCls}
        >
          {hostText}
        </button>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            onNavigate('home')
            onRefresh()
          }}
          title={t('auto.components.QuiboShell.refreshEngineStatus', 'Refresh engine status')}
          className={btnCls}
        >
          <span
            className={`size-1.5 rounded-full ${health?.engineOnline ? 'bg-[#34d399]' : 'bg-[#6e6e77]'}`}
          />
          {health?.engineOnline
            ? t('auto.components.QuiboShell.engine', 'Engine')
            : t('auto.components.QuiboShell.engineOffline', 'Engine offline')}
        </button>
        <span className="text-[#232327]">|</span>
        <button
          type="button"
          onClick={() => onNavigate('tasks')}
          title={t('auto.components.QuiboShell.openTasksBoard', 'Open Tasks board')}
          className={btnCls}
        >
          {health?.notionConnected
            ? t('auto.components.QuiboShell.notionSynced', 'Notion synced')
            : t('auto.components.QuiboShell.notionOff', 'Notion off')}
        </button>
        <span className="text-[#232327]">|</span>
        <button
          type="button"
          onClick={() => onNavigate('agents')}
          title={t('auto.components.QuiboShell.openAgentsTerminal', 'Open Agents terminal')}
          className={btnCls}
        >
          {t('auto.components.QuiboShell.agentsCount', '{{value0}} agents', {
            value0: runningAgentsCount
          })}
        </button>
      </div>
    </footer>
  )
}
