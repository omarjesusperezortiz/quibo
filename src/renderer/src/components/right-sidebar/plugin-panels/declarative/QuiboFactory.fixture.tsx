import { useEffect, useRef, useState } from 'react'
import { RailPage } from '@/components/rail-page/RailPage'
import { RailPageHeader } from '@/components/rail-page/RailPageHeader'
import {
  FACTORY_MAIN_TAB_KEY,
  QUIBO_FACTORY_PLUGIN_KEY
} from '@/components/factory-page/quibo-factory-view'
import { useFactoryDefaultLanding } from '@/components/factory-page/use-factory-default-landing'
import { Button } from '@/components/ui/button'
import { PluginDeclarativeView } from '@/components/plugins/declarative/PluginDeclarativeView'
import { answer } from './quibo-factory-answers-mocks'
import { defineFixture } from '@/component-fixtures/component-fixture'
import { usePluginPanelsStore } from '@/store/plugins/catalog/plugin-contribution-catalog'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { getDefaultSettings } from '../../../../../../shared/orca-profiles/constants'
import type { PluginHostListEntry } from '../../../../../../shared/plugins/plugin-list-entry'
import type { PluginDeclarativeNode } from '../../../../../../shared/plugins/declarative/plugin-declarative-catalog'
import { parsePluginDeclarativeRender } from '../../../../../../shared/plugins/declarative/plugin-declarative-messages'
import { installOrcaDeclarativeRuntime } from '../../../../../../shared/plugins/declarative/runtime/orca-module'
import type { OrcaPanelModule } from '../../../../../../shared/plugins/declarative/runtime/declarative-runtime-types'

// A glob keeps the plugin's own `orca` typings out of the renderer typecheck.
const panels = import.meta.glob<OrcaPanelModule>(
  '../../../../../../../resources/plugins/launch/quibo.quibo-factory/src/factory-{,glance-}panel.tsx'
)

function QuiboFactory({ file = 'factory-panel' }: { file?: string }) {
  const [shown, setShown] = useState<{
    tree: PluginDeclarativeNode | null
    document: string
    revision: number
  } | null>(null)
  const handlers = useRef(new Map<string, (payload: unknown) => void>())
  useEffect(() => {
    const runtime = installOrcaDeclarativeRuntime({
      bridge: {
        plugin: { request: answer, on: () => ({ dispose: () => undefined }) },
        on: (event, handler) => {
          handlers.current.set(event, handler)
          return { dispose: () => undefined }
        }
      },
      post: (event, payload) => {
        if (event !== 'ui.render') {
          return
        }
        const rendered = parsePluginDeclarativeRender(payload)
        if (rendered.ok) {
          setShown(rendered)
          const { document, revision } = rendered
          queueMicrotask(() =>
            handlers.current.get('ui.ack')?.({ document, revision, accepted: true })
          )
        } else {
          console.error(rendered.error)
        }
      }
    })
    // Strict mode mounts twice; only the runtime that stays may run the panel's setup.
    let disposed = false
    const load = Object.entries(panels).find(([path]) => path.endsWith(`/${file}.tsx`))?.[1]
    void load?.().then(async (module) => {
      if (!disposed) {
        await runtime.boot(module)
      }
    })
    return () => {
      disposed = true
      runtime.dispose()
    }
  }, [file])
  return (
    <PluginDeclarativeView
      tree={shown?.tree ?? null}
      onEvent={(callback, args) => {
        const { document, revision } = shown ?? {}
        handlers.current.get('ui.event')?.({ document, revision, callback, args })
      }}
      onOpenLink={() => undefined}
      onLoadImage={async () => null}
    />
  )
}

async function until(ready: () => boolean): Promise<void> {
  while (!ready()) {
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
}

// The same frame FactoryPage draws; PluginDeclarativeView stands in for its plugin host.
function FactoryScreen() {
  return (
    <div className="flex h-[868px] flex-col">
      <RailPage as="main">
        <RailPageHeader
          title="Factory"
          close={{ label: 'Close Factory', tooltip: 'Close Factory', onClose: () => undefined }}
        />
        <div className="flex min-h-0 flex-1 flex-col">
          <QuiboFactory />
        </div>
      </RailPage>
    </div>
  )
}

function DefaultLanding() {
  useFactoryDefaultLanding()
  const view = useAppStoreKey('activeView')
  return view === 'factory' ? <FactoryScreen /> : <p className="p-4">Not landed yet</p>
}

// Sidebar width, so a tab row that does not fit shows.
export const board = defineFixture({
  width: 350,
  render: () => <QuiboFactory />,
  interact: async (frame) => {
    await until(() => Boolean(frame.textContent?.includes('DEMO-115')))
  }
})

export const org = defineFixture({
  width: 350,
  render: () => <QuiboFactory />,
  interact: async (frame) => {
    const tab = () =>
      [...frame.querySelectorAll<HTMLElement>('[role="tab"]')].find(
        (element) => element.textContent === 'Org'
      )
    await until(() => Boolean(tab()))
    tab()?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
    await until(() => Boolean(frame.textContent?.includes('Budgets')))
  }
})

export const main = defineFixture({
  width: 1280,
  render: () => <FactoryScreen />,
  interact: async (frame) => {
    await until(() => Boolean(frame.textContent?.includes('DEMO-115')))
  }
})

export const needsYou = defineFixture({
  width: 1280,
  render: () => <FactoryScreen />,
  interact: async (frame) => {
    const tab = () =>
      [...frame.querySelectorAll<HTMLElement>('[role="tab"]')].find((element) =>
        element.textContent?.startsWith('Needs you')
      )
    await until(() => tab()?.textContent === 'Needs you4')
    tab()?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))
    await until(() => Boolean(frame.textContent?.includes('DEMO-111')))
  }
})

export const ticket = defineFixture({
  width: 1280,
  render: () => <FactoryScreen />,
  interact: async (frame) => {
    const card = () =>
      [...frame.querySelectorAll<HTMLElement>('span, p, div')].find(
        (element) => element.textContent === 'DEMO-104'
      )
    await until(() => Boolean(card()))
    card()?.click()
    await until(() => Boolean(frame.textContent?.includes('Approve spec')))
  }
})

export const glance = defineFixture({
  width: 350,
  render: () => (
    <>
      <div className="border-b border-border p-2">
        <Button size="sm" className="w-full">
          Open Factory
        </Button>
      </div>
      <QuiboFactory file="factory-glance-panel" />
    </>
  ),
  interact: async (frame) => {
    await until(() => Boolean(frame.textContent?.includes('Needs you (4)')))
  }
})

const press = (element: HTMLElement | null | undefined) =>
  element?.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))

const byText = (frame: HTMLElement, selector: string, text: string) =>
  [...frame.querySelectorAll<HTMLElement>(selector)].find(
    (element) => element.textContent === text
  ) ?? null

export const panelsList = defineFixture({
  width: 1280,
  render: () => <FactoryScreen />,
  interact: async (frame) => {
    await until(() => Boolean(frame.textContent?.includes('DEMO-115')))
    const panelsTab = (): HTMLElement | null => byText(frame, '[role="tab"]', 'Panels')
    // A press sent against a stale plugin render is dropped; pressing a landed tab reloads it.
    while (!panelsTab()) {
      press(byText(frame, '[role="tab"]', 'More'))
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    while (panelsTab()?.getAttribute('aria-selected') !== 'true') {
      press(panelsTab())
      await new Promise((resolve) => setTimeout(resolve, 500))
    }
    await until(() => Boolean(frame.textContent?.includes('Last run')))
  }
})

export const pullRequest = defineFixture({
  width: 1280,
  render: () => <FactoryScreen />,
  interact: async (frame) => {
    await until(() => Boolean(byText(frame, 'span, p, div', 'DEMO-110')))
    byText(frame, 'span, p, div', 'DEMO-110')?.click()
    await until(() => Boolean(frame.textContent?.includes('CI failed')))
  }
})

// A launch with an engine configured: the real landing hook switches to the Factory.
export const landing = defineFixture({
  width: 1280,
  store: {
    hydrationSucceeded: true,
    activeView: 'terminal',
    activeModal: 'none',
    settings: { ...getDefaultSettings('/home/demo'), pluginSystemEnabled: true }
  },
  setup: () => {
    // Landing only reads these fields.
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: partial list entry for a mocked screen
    const plugin = {
      pluginKey: QUIBO_FACTORY_PLUGIN_KEY,
      name: 'Factory',
      status: 'running',
      panels: [{ tabKey: FACTORY_MAIN_TAB_KEY, id: 'factory-main', title: 'Factory' }]
    } as unknown as PluginHostListEntry
    window.api.plugins.list = async () => [plugin]
    window.api.plugins.getSettings = async () => ({
      settings: [],
      values: { engineUrl: 'http://engine.example.com' }
    })
    usePluginPanelsStore.getState().setPlugins([plugin])
  },
  render: () => <DefaultLanding />,
  interact: async (frame) => {
    await until(() => Boolean(frame.textContent?.includes('DEMO-115')))
  }
})
