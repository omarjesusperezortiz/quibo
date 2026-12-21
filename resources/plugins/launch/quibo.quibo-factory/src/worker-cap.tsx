import { Badge, Callout, Heading, Row, Stack, Text } from 'orca'
import type { CapSource, Workers } from './workers-protocol'

type Counts = NonNullable<Workers['list']>

const SOURCE: Record<CapSource, (max: number) => string> = {
  engine: () => "Cap from this machine's engine dispatcher",
  org: () => "Cap from the organisation's maxConcurrent",
  default: (max) => `Default cap of ${max}; set maxConcurrent for this organisation`
}

/** The Workers heading: working agents against the cap, idle or done ones apart. */
export function WorkerCap({
  list,
  max,
  capSource
}: {
  list: Counts
  max: number
  capSource: CapSource
}) {
  const over = list.working > max
  const notes = [`${list.idle} idle or done`, SOURCE[capSource](max)]
  return (
    <Stack gap="sm">
      <Row justify="between">
        <Heading>Workers</Heading>
        <Badge tone={over ? 'warning' : 'neutral'}>{`${list.working}/${max} working`}</Badge>
      </Row>
      <Text muted size="sm">
        {notes.join(' · ')}
      </Text>
      {over ? (
        <Callout tone="warning" title={`Over the cap: ${list.working} working, cap ${max}`}>
          <Text>{`Working agents exceed the cap by ${list.working - max}.`}</Text>
        </Callout>
      ) : null}
    </Stack>
  )
}
