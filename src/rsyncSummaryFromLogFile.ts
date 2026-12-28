import { type DiskInformation, diskInformationFromDirectory } from './utils/disk'

export async function rsyncSummaryFromLogFile(props: {
  name: string
  backupTime: Date
  backupDurationInSeconds: number
  source: string
  destination: string
  logFileContent: string
  availableBackups: string[]
  deletedBackups: string[]
}): Promise<RsyncSummary> {
  const {
    name,
    source,
    destination,
    backupTime,
    logFileContent,
    backupDurationInSeconds,
    deletedBackups,
    availableBackups,
  } = props
  const lines = logFileContent.split('\n')
  const counts = {
    numberOfFiles: 0,
    numberOfRegularFilesTransferred: 0,
    totalFileSize: 0,
    totalTransferredFileSize: 0,
  }
  for (const rawLine of lines) {
    const line = removeDateTimeAndPidFromLine(rawLine.trim())
    if (line.startsWith('Number of files')) {
      counts.numberOfFiles = parseNumberOfFiles(line)
    } else if (line.startsWith('Number of regular files transferred')) {
      counts.numberOfRegularFilesTransferred = parseNumber(line)
    } else if (line.startsWith('Total file size')) {
      counts.totalFileSize = parseSummaryValue(line)
    } else if (line.startsWith('Total transferred file size')) {
      counts.totalTransferredFileSize = parseSummaryValue(line)
    }
  }
  const disk = await diskInformationFromDirectory(destination)
  return {
    name,
    backupTime,
    backupDurationInSeconds,
    source,
    destination,
    ...counts,
    disk,
    deletedBackups,
    availableBackups,
  }
}

export interface RsyncSummary {
  name: string
  backupTime: Date
  backupDurationInSeconds: number
  source: string
  destination: string
  numberOfFiles: number
  numberOfRegularFilesTransferred: number
  totalFileSize: number
  totalTransferredFileSize: number
  deletedBackups: string[]
  availableBackups: string[]
  disk: DiskInformation
}

function removeDateTimeAndPidFromLine(line: string) {
  return line.split(' ').slice(3).join(' ')
}

function parseNumberOfFiles(line: string) {
  const value = line.match(/reg: ([0-9,.]+),/)?.[1]
  if (!value) throw new Error('Invalid rsync summary')
  return Number.parseInt(value.replace(',', '').replace('.', ''), 10)
}

function parseSummaryValue(line: string) {
  const parsed = line.split(':', 2)[1]?.trim().split(' ')[0]
  if (!parsed) throw new Error('Invalid rsync summary')
  return parseTextAsBytes(parsed)
}

export function parseTextAsBytes(text: string) {
  const factor = unitFactor(text.slice(-1))
  if (factor !== 1) text = text.slice(0, -1)
  return Number.parseFloat(text) * factor
}

function unitFactor(char: string) {
  if (char === 'K') return 1000
  if (char === 'M') return 1000000
  if (char === 'G') return 1000000000
  if (char === 'T') return 1000000000000
  return 1
}

function parseNumber(line: string) {
  const n = line.split(':', 2)[1]?.trim().replace(',', '').replace('.', '')
  if (!n) throw new Error('Invalid rsync summary')
  return Number.parseInt(n, 10)
}
