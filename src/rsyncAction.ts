import { existsSync, mkdirSync } from 'node:fs'
import { nowUTC } from './utils/nowUTC'
import { availableBackups, backupDirectory, backupMarkerExists, latestBackups } from './backup'
import { rsync } from './rsync'
import { deleteBackup } from './backup'
import { expiredBackups } from './expiredBackups'
import {
  incomplete,
  isBackupStillRunning,
  removeIncompleteMarker,
  takeOverIncompleteBackup,
  writeIncompleteMarker,
} from './handleIncompleteBackup'
import { linkDestination, pointLatestTo } from './latestBackup'
import type { Strategy } from './types'
import { rsyncSummaryFromLogFile } from './rsyncSummaryFromLogFile'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { millisecondsToSeconds } from 'date-fns'
import { unknownErrorToPlainObject } from './utils/errors'

export async function rsyncAction(name: string, source: string, destination: string, options: Options) {
  try {
    if (!existsSync(source)) throw new Error('Source folder does not exist')
    if (!existsSync(destination)) throw new Error('Destination folder does not exist')
    if (!backupMarkerExists(destination)) throw new Error('Backup marker does not exist')

    const { strategy, summaryDir, logDir, filter } = options

    const now = nowUTC()
    const startTime = now.getTime()
    const backupDir = backupDirectory(destination, now)
    const logFilename = `${name}-${basename(backupDir)}`
    const logFile = logDir ? join(logDir, `${logFilename}.log`) : `/tmp/${logFilename}.log`

    const incompleteData = await incomplete(destination)
    if (incompleteData && (await isBackupStillRunning(incompleteData)))
      throw new Error('Backup is still running')

    // Mark this run before anything is created or renamed. If writing the marker fails (disk full), the
    // destination stays as it is: no folder without a marker that would look like a complete backup.
    // The marker holds the pid of this process, which waits for rsync until it ends.
    writeIncompleteMarker(destination, { pid: process.pid.toString(), backupDir })
    if (incompleteData) await takeOverIncompleteBackup(backupDir, incompleteData)

    // hard link against the last backup that finished, never against the folder of a failed run
    const previousBackup = await linkDestination(destination, backupDir)

    mkdirSync(backupDir, { recursive: true })
    await rsync({ source, backupDir, previousBackup, logFile, filters: filter })
    // on failure rsync throws and the marker stays: the next run continues this backup
    removeIncompleteMarker(destination)
    await pointLatestTo(destination, backupDir)

    // only delete expired backups once the new backup is complete, so a failed run never deletes anything
    const backupsToDelete = expiredBackups(await latestBackups(destination), strategy)
    for (const backup of backupsToDelete) deleteBackup(backup)

    const backupDurationInSeconds = millisecondsToSeconds(Date.now() - startTime)

    if (summaryDir) {
      const summaryFile = `${summaryDir}/${logFilename}.json`
      const logFileContent = await readFile(logFile, 'utf-8')
      const availableBackupsNames = (await availableBackups(destination)).map(({ name }) => name)
      const summary = await rsyncSummaryFromLogFile({
        name,
        source,
        destination: backupDir,
        backupTime: now,
        backupDurationInSeconds,
        deletedBackups: backupsToDelete.map(({ name }) => name),
        availableBackups: availableBackupsNames,
        logFileContent,
      })
      await writeFile(summaryFile, JSON.stringify(summary, null, 2))
      console.log(`Summary written to ${summaryFile}`)
    }
  } catch (error) {
    console.log('backup command failed', unknownErrorToPlainObject(error))
    throw error
  }
}

interface Options {
  strategy: Strategy[]
  summaryDir?: string
  logDir?: string
  filter: string[]
}
