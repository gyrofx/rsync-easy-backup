# backup-easy-rsync

## Installation

Install the latest release to `/usr/local/bin` (Linux x86_64 and aarch64):

```bash
curl -fsSL https://raw.githubusercontent.com/gyrofx/rsync-easy-backup/main/install.sh | sh
```

Then check that it works:

```bash
rsync-easy-backup --help
```

## How a backup works

`rsync-easy-backup backup <name> <source> <destination>` copies `source` into a new folder
`destination/YYYY-MM-DD-HHmmss`. The destination needs an empty `backup.marker` file.

- Unchanged files are hard links to the backup that `latest` points to, so every folder is a full
  copy that only takes the space of what changed. Without `latest`, the newest folder is used.
- `latest` only moves to the new folder once the backup succeeded. A failed run never becomes the
  base of the next backup.
- While a backup runs, `destination/.incomplete` names its folder. If the run fails, the marker
  stays and the next run continues that folder under a new name. If the marker cannot be written
  (disk full), nothing is created.
- After a successful backup, expired backups are deleted (`--strategy`, default `1:1 30:7 365:30`).
  Nothing is deleted to make room: a full disk makes the backup fail with exit code 1.

## Development

To install dependencies:

```bash
bun install
```

To run:

```bash
bun run start
```
