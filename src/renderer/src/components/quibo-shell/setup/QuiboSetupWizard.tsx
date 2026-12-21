import type React from 'react'
import { useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Copy, Minus, X } from 'lucide-react'
import type { QuiboSetupProgress, QuiboSetupStepId } from './quibo-setup-model'
import { useTranslate } from '@/i18n/use-translate'
import { getQuiboSetupSteps } from './quibo-setup-steps'

type QuiboSetupWizardProps = {
  progress: QuiboSetupProgress
  hostLabel: string
  pairedHostCount: number
  onAction: (id: QuiboSetupStepId) => void
  onSetSkipped: (id: QuiboSetupStepId, skipped: boolean) => void
  onClose: () => void
  onDismiss: () => void
}

export function QuiboSetupStatusDot({
  status,
  index
}: {
  status: 'done' | 'skipped' | 'todo'
  index: number
}): React.JSX.Element {
  if (status === 'done') {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#34d399]/15 text-[#34d399]">
        <Check className="size-3" />
      </span>
    )
  }
  if (status === 'skipped') {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#1c1c20] text-[#6e6e77]">
        <Minus className="size-3" />
      </span>
    )
  }
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-[#2f2f36] font-mono text-[10.5px] text-[#a1a1aa]">
      {index}
    </span>
  )
}

export function QuiboSetupWizard({
  progress,
  hostLabel,
  pairedHostCount,
  onAction,
  onSetSkipped,
  onClose,
  onDismiss
}: QuiboSetupWizardProps): React.JSX.Element {
  const t = useTranslate()
  const steps = getQuiboSetupSteps(t, hostLabel)
  const [activeId, setActiveId] = useState<QuiboSetupStepId>(progress.firstTodo ?? 'host')
  const [copied, setCopied] = useState(false)
  const activeIndex = Math.max(
    0,
    steps.findIndex((s) => s.id === activeId)
  )
  const step = steps[activeIndex]
  const status = progress.status[step.id]
  const isLast = activeIndex === steps.length - 1

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const goTo = (index: number): void => {
    const next = steps[Math.min(steps.length - 1, Math.max(0, index))]
    setActiveId(next.id)
    setCopied(false)
  }

  const copyCommand = (): void => {
    if (!step.command) {
      return
    }
    void navigator.clipboard
      ?.writeText(step.command)
      .then(() => setCopied(true))
      .catch(() => {})
  }

  const doneDetail =
    step.id === 'host' && pairedHostCount > 0
      ? t('quibo.setup.hostsPaired', '{{count}} hosts paired.', {
          count: pairedHostCount,
          defaultValue_one: '{{count}} host paired.'
        })
      : t('quibo.setup.detectedDone', 'Detected — this step is done.')

  return (
    <div
      data-testid="quibo-setup-wizard"
      role="dialog"
      aria-modal="true"
      aria-label={t('quibo.setup.title', 'Set up Quibo')}
      className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <div className="flex h-[460px] w-full max-w-[760px] overflow-hidden rounded-[12px] border border-[#2f2f36] bg-[#131316] shadow-2xl">
        <aside className="flex w-[230px] shrink-0 flex-col border-r border-[#232327] bg-[#101012] p-4">
          <div className="text-[14px] font-semibold text-[#ececef]">
            {t('quibo.setup.title', 'Set up Quibo')}
          </div>
          <div className="mt-0.5 text-[11.5px] text-[#6e6e77]">
            {t('quibo.setup.doneOf', '{{done}} of {{total}} done', {
              done: progress.doneCount,
              total: progress.total
            })}
          </div>
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-[#1c1c20]">
            <div
              className="h-full rounded-full bg-[#34d399] transition-[width]"
              style={{ width: `${(progress.doneCount / progress.total) * 100}%` }}
            />
          </div>
          <ol className="mt-4 flex flex-col gap-1">
            {steps.map((s, index) => (
              <li key={s.id}>
                <button
                  type="button"
                  onClick={() => goTo(index)}
                  className={`flex w-full items-center gap-2.5 rounded-md px-2 py-2 text-left text-[12.5px] transition-colors ${
                    s.id === step.id
                      ? 'bg-[#1c1c20] text-[#ececef]'
                      : 'text-[#a1a1aa] hover:bg-[#18181b] hover:text-[#ececef]'
                  }`}
                >
                  <QuiboSetupStatusDot status={progress.status[s.id]} index={index + 1} />
                  <span className="min-w-0 flex-1 leading-4">{s.title}</span>
                </button>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={onDismiss}
            className="mt-auto text-left text-[11.5px] text-[#6e6e77] transition-colors hover:text-[#ececef]"
          >
            {t('quibo.setup.dontShowAgain', 'Don’t show this again')}
          </button>
        </aside>

        <section className="flex min-w-0 flex-1 flex-col p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-mono text-[11px] text-[#6e6e77]">
                {t('quibo.setup.stepOf', 'Step {{n}} of {{total}}', {
                  n: activeIndex + 1,
                  total: steps.length
                })}
              </div>
              <h2 className="mt-1 text-[17px] font-semibold tracking-[-0.01em] text-[#ececef]">
                {step.title}
              </h2>
            </div>
            <button
              type="button"
              aria-label={t('quibo.setup.close', 'Close setup')}
              onClick={onClose}
              className="rounded p-1 text-[#6e6e77] transition-colors hover:bg-[#1c1c20] hover:text-[#ececef]"
            >
              <X className="size-4" />
            </button>
          </div>

          <p className="mt-3 text-[12.5px] leading-5 text-[#a1a1aa]">{step.body}</p>
          <ol className="mt-3 flex list-decimal flex-col gap-1 pl-5 text-[12.5px] leading-5 text-[#a1a1aa]">
            {step.bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ol>

          {step.command ? (
            <div className="mt-3 flex items-center gap-2 rounded-md border border-[#232327] bg-[#0b0b0c] px-3 py-2 font-mono text-[12px] text-[#ececef]">
              <span className="min-w-0 flex-1 truncate">{step.command}</span>
              <button
                type="button"
                onClick={copyCommand}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#a1a1aa] transition-colors hover:bg-[#1c1c20] hover:text-[#ececef]"
              >
                {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
                {copied ? t('quibo.setup.copied', 'Copied') : t('quibo.setup.copy', 'Copy')}
              </button>
            </div>
          ) : null}

          {status === 'done' ? (
            <div className="mt-4 rounded-md border border-[#34d399]/30 bg-[#34d399]/10 px-3 py-2 text-[12px] text-[#ececef]">
              {doneDetail}
            </div>
          ) : null}

          <div className="mt-5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onAction(step.id)}
              className="rounded-md bg-[#ececef] px-3 py-1.5 text-[12px] font-semibold text-[#0b0b0c] transition-opacity hover:opacity-90"
            >
              {step.actionLabel}
            </button>
            {status === 'todo' ? (
              <button
                type="button"
                onClick={() => {
                  onSetSkipped(step.id, true)
                  if (!isLast) {
                    goTo(activeIndex + 1)
                  }
                }}
                className="rounded-md border border-[#2f2f36] px-3 py-1.5 text-[12px] text-[#a1a1aa] transition-colors hover:bg-[#1c1c20] hover:text-[#ececef]"
              >
                {t('quibo.setup.skip', 'Skip for now')}
              </button>
            ) : status === 'skipped' ? (
              <button
                type="button"
                onClick={() => onSetSkipped(step.id, false)}
                className="rounded-md border border-[#2f2f36] px-3 py-1.5 text-[12px] text-[#a1a1aa] transition-colors hover:bg-[#1c1c20] hover:text-[#ececef]"
              >
                {t('quibo.setup.undoSkip', 'Undo skip')}
              </button>
            ) : null}
          </div>

          <div className="mt-auto flex items-center justify-between border-t border-[#232327] pt-4">
            <button
              type="button"
              disabled={activeIndex === 0}
              onClick={() => goTo(activeIndex - 1)}
              className="inline-flex items-center gap-1 text-[12px] text-[#a1a1aa] transition-colors hover:text-[#ececef] disabled:opacity-40"
            >
              <ArrowLeft className="size-3.5" />
              {t('quibo.setup.back', 'Back')}
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={onClose}
                className="rounded-md bg-[#1c1c20] px-3 py-1.5 text-[12px] font-medium text-[#ececef] transition-colors hover:bg-[#222226]"
              >
                {progress.complete
                  ? t('quibo.setup.done', 'Done')
                  : t('quibo.setup.finishLater', 'Finish later')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => goTo(activeIndex + 1)}
                className="inline-flex items-center gap-1 rounded-md bg-[#1c1c20] px-3 py-1.5 text-[12px] font-medium text-[#ececef] transition-colors hover:bg-[#222226]"
              >
                {t('quibo.setup.next', 'Next')}
                <ArrowRight className="size-3.5" />
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
