import { formatComputerName } from './QuiboTopBar'
import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { QuiboMachineHealth } from '../../../../shared/quibo/control-room-types'
import type { QuiboClaudeLimits, QuiboComputerOption } from './quibo-shell-types'

type QuiboStatusBarProps = {
  activeComputer: QuiboComputerOption
  health: QuiboMachineHealth | null
  claudeLimits: QuiboClaudeLimits
  runningAgentsCount: number
}

export function QuiboStatusBar({
  activeComputer,
  health,
  claudeLimits,
  runningAgentsCount
}: QuiboStatusBarProps): React.JSX.Element {
  const t = useTranslate()
  const hostText = health?.address
    ? `${formatComputerName(health.hostname) || activeComputer.label} · ${health.address}`
    : health?.hostname
      ? formatComputerName(health.hostname)
      : activeComputer.label
  return (
    <footer
      data-quibo-status-bar=""
      className="flex h-[26px] shrink-0 items-center justify-between border-t border-[#232327] bg-[#101012] px-3 font-mono text-[11px] text-[#6e6e77] select-none"
    >
      <div className="flex items-center gap-3">
        <span>
          {t('auto.components.quibo-shell.QuiboStatusBar.used', 'Used')}{' '}
          <strong className="font-medium text-[#a1a1aa]">{health?.cpuPercent ?? 0}%</strong>{' '}
          {t('auto.components.quibo-shell.QuiboStatusBar.cpu', 'CPU')}
        </span>
        {claudeLimits.fiveHourPercent !== null ? (
          <span className="inline-flex items-center gap-1">
            <span className="size-1.5 rounded-full bg-[#34d399]" />
            <strong className="font-medium text-[#a1a1aa]">
              {claudeLimits.fiveHourPercent}%
            </strong>{' '}
            {t('auto.components.quibo-shell.QuiboStatusBar.fiveHour', '5h')}
            {claudeLimits.weeklyPercent !== null ? (
              <>
                {' · '}
                <strong className="font-medium text-[#a1a1aa]">
                  {claudeLimits.weeklyPercent}%
                </strong>{' '}
                {t('auto.components.quibo-shell.QuiboStatusBar.weekShort', 'wk')}
              </>
            ) : null}
          </span>
        ) : null}
        <span className="text-[#2f2f36]">|</span>
        <span>{hostText}</span>
      </div>
      <div className="flex items-center gap-3">
        <span className="inline-flex items-center gap-1.5">
          <span
            className={
              health?.engineOnline
                ? 'size-1.5 rounded-full bg-[#34d399]'
                : 'size-1.5 rounded-full bg-[#71717a]'
            }
          />
          <span>
            {health?.engineOnline
              ? t('auto.components.quibo-shell.QuiboStatusBar.engine', 'Engine')
              : t('auto.components.quibo-shell.QuiboStatusBar.engineOffline', 'Engine offline')}
          </span>
        </span>
        {health?.notionConnected ? (
          <>
            <span className="text-[#2f2f36]">|</span>
            <span>
              {t('auto.components.quibo-shell.QuiboStatusBar.notionSynced', 'Notion synced')}
            </span>
          </>
        ) : null}
        <span className="text-[#2f2f36]">|</span>
        <span>
          {t('auto.components.quibo-shell.QuiboStatusBar.agentsCount', '{{value0}} agents', {
            value0: runningAgentsCount
          })}
        </span>
      </div>
    </footer>
  )
}
