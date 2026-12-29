import type React from 'react'
import { Check, UserRound, X } from 'lucide-react'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import type { QuiboPipelineRow } from './quibo-pipeline-rows'
import { pipelineTrack, type PipelineTrackStep } from './quibo-pipeline-track'
import { pipelineRowTone, STATE_TEXT, type QuiboStateTone } from './quibo-state-tone'
import { pipelinePhaseLabel } from './QuiboPipelineRow'
import { NotKnown } from './QuiboUsageTable'

/** More finished steps than this become one tick with their number. */
const MAX_TICKS = 5

/** Workflows name steps like `approve-spec`; a name someone wrote out stays as it is. */
function stepLabel({ kind, name }: PipelineTrackStep, t: Translate): string {
  if (kind === 'phase') {
    return pipelinePhaseLabel(name, t)
  }
  const words = /^[a-z0-9-]+$/.test(name) ? name.replaceAll('-', ' ') : name
  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function pipelineTrackTone(row: QuiboPipelineRow): QuiboStateTone {
  if (row.section === 'needs-you') {
    return row.group === 'stuck' ? 'problem' : 'waiting'
  }
  const inCloud = row.places.length === 1 && row.places[0] === 'cloud'
  const tone = pipelineRowTone(row)
  return tone === 'active' && inCloud ? 'elsewhere' : tone
}

function Line({ passed, long }: { passed?: boolean; long?: boolean }): React.JSX.Element {
  return (
    <span
      className={cn(
        'h-px min-w-1.5 flex-[1_1_8px]',
        !long && 'max-w-8',
        passed ? [STATE_TEXT.active, 'bg-current/60'] : 'bg-muted-foreground/40'
      )}
    />
  )
}

function Tick({ count }: { count?: number }): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex h-4 min-w-4 shrink-0 items-center justify-center gap-0.5 rounded-[5px] bg-current/15 text-2xs font-medium tabular-nums',
        count !== undefined && 'px-1',
        STATE_TEXT.active
      )}
    >
      <Check className="size-3" />
      {count}
    </span>
  )
}

const MARKS: Partial<Record<QuiboStateTone, React.ReactNode>> = {
  problem: <X className="size-3 shrink-0" />,
  waiting: <UserRound className="size-3 shrink-0" />
}

/** The ticket's own steps on a line: the current and the next one by name, the others counted. */
export function QuiboPipelineTrack({ row }: { row: QuiboPipelineRow }): React.JSX.Element {
  const t = useTranslate()
  const track = pipelineTrack(row)
  if (!track) {
    return (
      <span className="flex h-6 items-center text-xs">
        <NotKnown />
      </span>
    )
  }
  const { passed, current, next, later, total } = track
  const tone = pipelineTrackTone(row)
  const done = !current && !row.cancelled
  const label = current
    ? t('quibo.shell.pipeline.stepOf', 'Step {{number}} of {{total}}: {{step}}', {
        number: passed + 1,
        total,
        step: stepLabel(current, t)
      })
    : done
      ? t('quibo.shell.pipeline.allStepsDone', 'All steps done')
      : t('quibo.shell.factory.cancelled', 'Cancelled')
  const ticks = passed > MAX_TICKS ? 1 : passed
  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      data-testid="quibo-pipeline-track"
      className="flex h-6 min-w-0 items-center text-xs"
    >
      <span className="size-2 shrink-0 rounded-[3px] border border-muted-foreground/60" />
      {Array.from({ length: ticks }, (_, index) => (
        <span key={index} className="contents">
          <Line passed />
          <Tick count={passed > MAX_TICKS ? passed : undefined} />
        </span>
      ))}
      {current ? (
        <>
          <Line passed={passed > 0} />
          <span
            data-state-tone={tone}
            className={cn(
              'inline-flex h-6 min-w-0 shrink-0 items-center gap-1.5 rounded-[7px] border border-current bg-current/10 px-2 font-medium',
              STATE_TEXT[tone]
            )}
          >
            {MARKS[tone] ?? <span className="size-1.5 shrink-0 rounded-full bg-current" />}
            <span className="max-w-48 truncate">{stepLabel(current, t)}</span>
          </span>
        </>
      ) : null}
      {row.cancelled ? (
        <>
          <Line />
          <span className="shrink-0 px-1.5 text-muted-foreground">
            {t('quibo.shell.factory.cancelled', 'Cancelled')}
          </span>
        </>
      ) : null}
      {next ? (
        <>
          <Line />
          <span className="inline-flex min-w-0 items-center gap-1.5 px-1.5 text-muted-foreground">
            <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/60" />
            <span className="truncate">{stepLabel(next, t)}</span>
          </span>
        </>
      ) : null}
      {later > 0 ? (
        <>
          <Line />
          <span className="shrink-0 px-1.5 text-muted-foreground tabular-nums">+{later}</span>
        </>
      ) : null}
      <Line passed={done} long />
      <span
        className={cn(
          'flex size-4.5 shrink-0 items-center justify-center rounded-[6px] border',
          done ? ['border-current bg-current', STATE_TEXT.active] : 'border-muted-foreground/40'
        )}
      >
        {done ? <Check className="size-3 text-background" /> : null}
      </span>
    </span>
  )
}
