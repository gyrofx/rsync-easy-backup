import { afterEach, beforeEach, describe, expect, it } from 'bun:test'
import { mkdirSync, mkdtempSync, readlinkSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { latestBackupDir, linkDestination, pointLatestTo } from './latestBackup'

let destination: string

beforeEach(() => {
  destination = mkdtempSync(join(tmpdir(), 'latest-test-'))
})
afterEach(() => rmSync(destination, { recursive: true, force: true }))

describe('latestBackupDir', () => {
  it('is undefined without latest', async () => {
    expect(await latestBackupDir(destination)).toBeUndefined()
  })

  it('resolves latest relative to the destination', async () => {
    const complete = backup('2026-11-21-120003')
    symlinkSync('2026-11-21-120003', join(destination, 'latest'))
    expect(await latestBackupDir(destination)).toBe(complete)
  })

  it('is undefined when latest points to a deleted backup', async () => {
    symlinkSync('2026-11-21-120003', join(destination, 'latest'))
    expect(await latestBackupDir(destination)).toBeUndefined()
  })
})

describe('linkDestination', () => {
  it('prefers latest over a newer folder of a failed run', async () => {
    const complete = backup('2026-11-21-120003')
    backup('2026-11-21-140003')
    symlinkSync('2026-11-21-120003', join(destination, 'latest'))

    expect(await linkDestination(destination, join(destination, '2026-12-28-080000'))).toBe(complete)
  })

  it('falls back to the newest backup without latest', async () => {
    backup('2026-11-21-120003')
    const newest = backup('2026-11-21-140003')

    expect(await linkDestination(destination, join(destination, '2026-12-28-080000'))).toBe(newest)
  })

  it('never links a backup against itself', async () => {
    const older = backup('2026-11-21-120003')
    const resumed = backup('2026-12-28-080000')
    symlinkSync('2026-12-28-080000', join(destination, 'latest'))

    expect(await linkDestination(destination, resumed)).toBe(older)
  })

  it('is undefined for the first backup', async () => {
    expect(await linkDestination(destination, join(destination, '2026-12-28-080000'))).toBeUndefined()
  })
})

describe('pointLatestTo', () => {
  it('creates latest', async () => {
    await pointLatestTo(destination, backup('2026-11-21-120003'))
    expect(readlinkSync(join(destination, 'latest'))).toBe('2026-11-21-120003')
  })

  it('replaces an existing latest and a leftover temporary link', async () => {
    backup('2026-11-21-120003')
    symlinkSync('2026-11-21-120003', join(destination, 'latest'))
    symlinkSync('gone', join(destination, 'latest.tmp'))

    await pointLatestTo(destination, backup('2026-12-28-080000'))

    expect(readlinkSync(join(destination, 'latest'))).toBe('2026-12-28-080000')
  })
})

function backup(name: string) {
  mkdirSync(join(destination, name))
  return join(destination, name)
}
