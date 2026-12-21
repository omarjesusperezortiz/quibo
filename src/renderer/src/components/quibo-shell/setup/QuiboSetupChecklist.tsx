import type React from 'react'
import type { QuiboSetupProgress, QuiboSetupStepId } from './quibo-setup-model'
import { useTranslate } from '@/i18n/use-translate'
import { getQuiboSetupSteps } from './quibo-setup-steps'
import { QuiboSetupStatusDot } from './QuiboSetupWizard'

type QuiboSetupChecklistProps = {
  progress: QuiboSetupProgress
  hostLabel: string
  onAction: (id: QuiboSetupStepId) => void
  onOpenWizard: () => void
  onHide: () => void
}

export function QuiboSetupChecklist({
  progress,
  hostLabel,
  onAction,
  onOpenWizard,
  onHide
}: QuiboSetupChecklistProps): React.JSX.Element {
  const t = useTranslate()
  const steps = getQuiboSetupSteps(t, hostLabel)
  return (
    <section
      data-testid="quibo-setup-checklist"
      className="rounded-[10px] border border-[#232327] bg-[#131316] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="text-[13px] font-semibold text-[#ececef]">
            {t('quibo.setup.finishTitle', 'Finish setting up Quibo')}
          </span>
          <span className="font-mono text-[11px] text-[#6e6e77]">
            {t('quibo.setup.countOf', '{{done}} of {{total}}', {
              done: progress.doneCount,
              total: progress.total
            })}
          </span>
          <div className="h-1 w-24 overflow-hidden rounded-full bg-[#1c1c20]">
            <div
              className="h-full rounded-full bg-[#34d399]"
              style={{ width: `${(progress.doneCount / progress.total) * 100}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenWizard}
            className="text-[11.5px] text-[#a1a1aa] transition-colors hover:text-[#ececef]"
          >
            {t('quibo.setup.guided', 'Guided setup →')}
          </button>
          <button
            type="button"
            onClick={onHide}
            className="text-[11.5px] text-[#6e6e77] transition-colors hover:text-[#ececef]"
          >
            {t('quibo.setup.hide', 'Hide')}
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
        {steps.map((step, index) => {
          const status = progress.status[step.id]
          return (
            <div
              key={step.id}
              className="flex items-center gap-3 rounded-lg border border-[#1c1c20] bg-[#101012] p-3"
            >
              <QuiboSetupStatusDot status={status} index={index + 1} />
              <div className="min-w-0 flex-1">
                <div
                  className={`truncate text-[12.5px] font-medium ${
                    status === 'todo' ? 'text-[#ececef]' : 'text-[#6e6e77]'
                  }`}
                >
                  {step.title}
                </div>
                <div className="mt-0.5 truncate text-[11.5px] text-[#6e6e77]">{step.short}</div>
              </div>
              {status === 'todo' ? (
                <button
                  type="button"
                  onClick={() => onAction(step.id)}
                  className="shrink-0 rounded-md border border-[#2f2f36] bg-[#1c1c20] px-2.5 py-1 text-[11.5px] font-medium text-[#ececef] transition-colors hover:bg-[#222226]"
                >
                  {step.actionLabel}
                </button>
              ) : null}
            </div>
          )
        })}
      </div>
    </section>
  )
}
