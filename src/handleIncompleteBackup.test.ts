import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  incomplete,
  isBackupStillRunning,
  removeIncompleteMarker,
  takeOverIncompleteBackup,
  writeIncompleteMarker,
} from './handleIncompleteBackup'

let destination: string

beforeEach(() => {
  destination = mkdtempSync(join(tmpdir(), 'incomplete-test-'))
})
afterEach(() => rmSync(destination, { recursive: true, force: true }))

describe('incomplete', () => {
  it('returns undefined without marker', async () => {
    expect(await incomplete(destination)).toBeUndefined()
  })

  it('reads a marker written by writeIncompleteMarker', async () => {
    writeIncompleteMarker(destination, { pid: '123', backupDir: '/some/dir' })
    expect(await incomplete(destination)).toEqual({ pid: '123', backupDir: '/some/dir' })
    expect(existsSync(join(destination, '.incomplete.tmp'))).toBe(false)
  })

  it.each([[''], ['{"pid": "12'], ['garbage']])(
    'falls back to the newest backup for corrupt marker %p',
    async (content) => {
      mkdirSync(join(destination, '2024-05-17-024315'))
      mkdirSync(join(destination, '2024-05-25-021541'))
      writeFileSync(join(destination, '.incomplete'), content)
      expect(await incomplete(destination)).toEqual({
        pid: undefined,
        backupDir: join(destination, '2024-05-25-021541'),
      })
    },
  )

  it('handles a corrupt marker without any backup', async () => {
    writeFileSync(join(destination, '.incomplete'), '')
    expect(await incomplete(destination)).toEqual({ pid: undefined, backupDir: undefined })
  })
})

describe('isBackupStillRunning', () => {
  it('is false without pid', async () => {
    expect(await isBackupStillRunning({ pid: undefined, backupDir: '/some/dir' })).toBe(false)
  })
})

describe('takeOverIncompleteBackup', () => {
  it('renames the incomplete backup and leaves the marker to the caller', async () => {
    const incompleteDir = join(destination, '2024-05-25-021541')
    const backupDir = join(destination, '2026-10-19-021541')
    mkdirSync(incompleteDir)
    writeFileSync(join(incompleteDir, 'file'), 'content')
    writeIncompleteMarker(destination, { pid: '123', backupDir })

    await takeOverIncompleteBackup(backupDir, { backupDir: incompleteDir })

    expect(existsSync(incompleteDir)).toBe(false)
    expect(readFileSync(join(backupDir, 'file'), 'utf-8')).toBe('content')
    expect(await incomplete(destination)).toEqual({ pid: '123', backupDir })
  })

  it('does nothing if the incomplete backup is gone', async () => {
    await takeOverIncompleteBackup(join(destination, 'new'), { backupDir: join(destination, 'missing') })
    expect(existsSync(join(destination, 'new'))).toBe(false)
  })
})

describe('removeIncompleteMarker', () => {
  it('removes the marker', () => {
    writeIncompleteMarker(destination, { pid: '123', backupDir: '/some/dir' })
    removeIncompleteMarker(destination)
    expect(existsSync(join(destination, '.incomplete'))).toBe(false)
  })
})
