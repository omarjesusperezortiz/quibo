import { createHash } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'

const MAX_BODY_BYTES = 2048

export function hashToken(token: string): Buffer {
  return createHash('sha256').update(token).digest()
}

export function send(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
    'cache-control': 'no-store'
  })
  res.end(payload)
}

export function notFound(res: ServerResponse): void {
  res.writeHead(404, { 'content-length': 0 })
  res.end()
}

export function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve) => {
    let size = 0
    const chunks: Buffer[] = []
    const timer = setTimeout(() => {
      req.destroy()
      resolve(undefined)
    }, 5000)
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) {
        clearTimeout(timer)
        req.destroy()
        resolve(undefined)
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      clearTimeout(timer)
      try {
        const json: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        resolve(json)
      } catch {
        resolve(undefined)
      }
    })
    req.on('error', () => {
      clearTimeout(timer)
      resolve(undefined)
    })
  })
}
