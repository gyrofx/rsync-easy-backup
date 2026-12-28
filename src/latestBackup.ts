import { readlink, rename, rm, stat, symlink } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { lastBackupDir, latestBackups } from './backup'

// `latest` points to the last backup that finished. It is only replaced after a backup succeeded, so a
// failed run, or a folder a failed run left behind, never becomes the base of the next backup.

/**
 * The backup to hard link against: the one `latest` points to. Without `latest` (first backup with this
 * version, or a destination where it was deleted) the newest backup folder.
 */
export async function linkDestination(destination: string, backupDir: string) {
  const latest = await latestBackupDir(destination)
  if (latest && latest !== backupDir) return latest
  const previousBackups = (await latestBackups(destination)).filter(({ path }) => path !== backupDir)
  return lastBackupDir(previousBackups)
}

/** the folder `latest` points to, if it exists */
export async function latestBackupDir(destination: string): Promise<string | undefined> {
  try {
    const target = join(destination, await readlink(join(destination, 'latest')))
    return (await stat(target)).isDirectory() ? target : undefined
  } catch {
    return undefined
  }
}

/** points `latest` to backupDir, replacing the old link in one step */
export async function pointLatestTo(destination: string, backupDir: string) {
  const tmp = join(destination, 'latest.tmp')
  await rm(tmp, { force: true })
  await symlink(basename(backupDir), tmp)
  await rename(tmp, join(destination, 'latest'))
}
