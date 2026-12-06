import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createServer, type Server } from 'node:http'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { downloadFile } from '../src/main/download'

let server: Server
let base = ''

beforeAll(async () => {
  server = createServer((req, res) => {
    const url = req.url ?? '/'
    if (url === '/redirect') {
      res.writeHead(302, { Location: '/ok' })
      res.end()
      return
    }
    if (url === '/ok') {
      const body = Buffer.from('hello world')
      res.writeHead(200, { 'Content-Length': String(body.length) })
      res.end(body)
      return
    }
    if (url === '/truncated') {
      res.writeHead(200, { 'Content-Length': '100' })
      res.write(Buffer.alloc(10, 0x61))
      setTimeout(() => res.destroy(), 20)
      return
    }
    res.writeHead(404)
    res.end('not found')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const addr = server.address()
  if (!addr || typeof addr === 'string') throw new Error('server did not bind')
  base = `http://127.0.0.1:${addr.port}`
})

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()))
})

async function tempDir(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'sc64-download-'))
}

describe('downloadFile', () => {
  it('writes the complete body and renames the .part file', async () => {
    const dir = await tempDir()
    const dest = join(dir, 'file.bin')
    const progress: number[] = []
    await downloadFile(`${base}/ok`, dest, { onProgress: (p) => progress.push(p.received) })
    expect(await readFile(dest, 'utf8')).toBe('hello world')
    expect(existsSync(`${dest}.part`)).toBe(false)
    expect(progress.at(-1)).toBe(11)
    await rm(dir, { recursive: true, force: true })
  })

  it('follows redirects', async () => {
    const dir = await tempDir()
    const dest = join(dir, 'redirected.bin')
    await downloadFile(`${base}/redirect`, dest)
    expect(await readFile(dest, 'utf8')).toBe('hello world')
    await rm(dir, { recursive: true, force: true })
  })

  it('rejects on an HTTP error status', async () => {
    const dir = await tempDir()
    await expect(downloadFile(`${base}/missing`, join(dir, 'missing.bin'))).rejects.toThrow(/HTTP 404/)
    expect(existsSync(join(dir, 'missing.bin'))).toBe(false)
    expect(existsSync(join(dir, 'missing.bin.part'))).toBe(false)
    await rm(dir, { recursive: true, force: true })
  })

  it('rejects a truncated response and removes the partial file', async () => {
    const dir = await tempDir()
    const dest = join(dir, 'truncated.bin')
    await expect(downloadFile(`${base}/truncated`, dest)).rejects.toThrow()
    expect(existsSync(dest)).toBe(false)
    expect(existsSync(`${dest}.part`)).toBe(false)
    await rm(dir, { recursive: true, force: true })
  })
})
