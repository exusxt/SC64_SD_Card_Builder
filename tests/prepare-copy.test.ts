import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prepare } from '../src/main/prepare'
import type { PrepareOptions } from '../src/shared/types'

const baseOptions: PrepareOptions = {
  destination: '',
  locale: 'en',
  mode: 'direct',
  downloadMenu: false,
  downloadMetadata: false,
  createFolders: false,
  writeMenuConfig: false,
  downloadEmulators: false,
  emulators: { nes: false, snes: false, gb: false, sms: false, chf: false },
  installDDIPL: false,
  ddiplSource: null,
  copyRoms: false,
  romSources: [],
  archiveSources: [],
  romTypes: [],
  createSaves: false,
  includeSubdirs: false,
  overwrite: false,
  organizeRoms: false,
  stockFolders: false,
  copyCheats: false,
  verify: false
}

async function tempRoot(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'sc64-copy-'))
}

describe('copyTree', () => {
  it('recreates empty folders when cloning a prepared card', async () => {
    const root = await tempRoot()
    const source = join(root, 'source')
    const dest = join(root, 'dest')
    await mkdir(join(source, 'menu', 'emulators'), { recursive: true })
    await mkdir(join(source, 'menu', 'metadata'), { recursive: true })
    await mkdir(join(dest, 'menu'), { recursive: true })
    await writeFile(join(source, 'menu', 'config.ini'), 'new')
    await writeFile(join(dest, 'menu', 'config.ini'), 'old')

    const res = await prepare(
      { ...baseOptions, mode: 'fromPrepared', preparedSource: source, destination: dest },
      { emit: () => {}, cancel: { cancelled: false } }
    )
    expect(res.ok).toBe(true)
    expect(existsSync(join(dest, 'menu', 'emulators'))).toBe(true)
    expect(existsSync(join(dest, 'menu', 'metadata'))).toBe(true)
    // A manual clone always replaces existing files.
    expect(await readFile(join(dest, 'menu', 'config.ini'), 'utf8')).toBe('new')
    await rm(root, { recursive: true, force: true })
  })

  it('keeps existing files in a staged copy when overwrite is off', async () => {
    const root = await tempRoot()
    const dest = join(root, 'dest')
    await mkdir(join(dest, 'menu'), { recursive: true })
    await writeFile(join(dest, 'menu', 'config.ini'), 'old')

    const res = await prepare(
      {
        ...baseOptions,
        mode: 'staged',
        destination: dest,
        createFolders: true,
        writeMenuConfig: true,
        overwrite: false
      },
      { emit: () => {}, cancel: { cancelled: false } }
    )
    expect(res.ok).toBe(true)
    expect(await readFile(join(dest, 'menu', 'config.ini'), 'utf8')).toBe('old')
    expect(existsSync(join(dest, 'menu', '64ddipl'))).toBe(true)
    expect(existsSync(join(dest, 'menu', 'emulators'))).toBe(true)
    await rm(root, { recursive: true, force: true })
  })

  it('replaces existing files in a staged copy when overwrite is on', async () => {
    const root = await tempRoot()
    const dest = join(root, 'dest')
    await mkdir(join(dest, 'menu'), { recursive: true })
    await writeFile(join(dest, 'menu', 'config.ini'), 'old')

    const res = await prepare(
      {
        ...baseOptions,
        mode: 'staged',
        destination: dest,
        createFolders: true,
        writeMenuConfig: true,
        overwrite: true
      },
      { emit: () => {}, cancel: { cancelled: false } }
    )
    expect(res.ok).toBe(true)
    const config = await readFile(join(dest, 'menu', 'config.ini'), 'utf8')
    expect(config).toContain('[menu]')
    expect(config).not.toBe('old')
    await rm(root, { recursive: true, force: true })
  })
})
