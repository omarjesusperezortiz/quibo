import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { appStoreActions } from '@/store/actions'

export function QuiboSetupWorkflowStep(): React.JSX.Element {
  const t = useTranslate()
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-foreground">
        {t(
          'quiboSetup.firstWorkflow.intro',
          'A workflow lists the steps a ticket goes through, the role that runs each step, and which steps wait for your approval. The engine routes each ticket to a workflow by its type and size.'
        )}
      </p>
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-foreground">
        <li>
          {t(
            'quiboSetup.firstWorkflow.open',
            'Open Factory › Org › Workflows and pick one to start with, or create one.'
          )}
        </li>
        <li>
          {t(
            'quiboSetup.firstWorkflow.ticket',
            'File a small ticket and watch it move through the Pipeline.'
          )}
        </li>
      </ol>
      <div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            appStoreActions.closeModal()
            appStoreActions.openFactoryPage()
          }}
        >
          {t('quiboSetup.firstWorkflow.openFactory', 'Open Factory')}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t(
          'quiboSetup.firstWorkflow.orgConfig',
          'Workflows come from your org config repo, set as the org= line in Library folders. Mark this step done once you have chosen one.'
        )}
      </p>
    </div>
  )
}
