# BACKUP_GUIDE.md — Device Tycoon backups, restore & retention

## Backup types

| Type | Created by | When |
|---|---|---|
| `auto_daily` | scheduled job (`/api/sim?mode=backup`) | daily at 03:00 UTC |
| `auto_weekly` | scheduled job | Sundays 03:00 UTC |
| `auto_monthly` | scheduled job | 1st of the month 03:00 UTC |
| `manual` | player ("＋ New backup" on the Cloud page) | on demand |
| `pre_restore` | system | automatically before every restore, import or conflict-overwrite |
| `import` | player | uploaded save files |

## Retention policy (configurable in `api/_lib/simulate.js` → `retention()`)

- last **7** daily backups
- last **4** weekly backups
- last **3** monthly backups

Older automatic backups are deleted by the scheduled job. Manual and pre-restore
backups are never auto-deleted.

## Manual operations (Cloud & Backups page)

- **Create** — snapshot of your company's current cloud state.
- **Download** — validated JSON file via `/api/backup?id=...` (owner-only).
- **Upload / import** — a save file is validated (structure, `meta.version ≤ 7`,
  `time`, numeric `money`) before it is accepted; invalid files are rejected.
- **Restore** — the flow, in order:
  1. confirm dialog,
  2. automatic `pre_restore` backup of the current state (never restore without a
     recovery point),
  3. transactional replace of the company state,
  4. game reloads the restored state.
- **Rename / Delete** — instant, owner-only.

## Safety rules enforced by the system

- Every backup belongs to exactly one account (Row Level Security; the API derives
  ownership from the verified JWT, never from the client).
- Restores and imports always create a `pre_restore` backup first.
- A failed import never touches existing data (validation happens before any write).
- Never claim success without verification: local-save migration re-downloads the
  uploaded state and byte-compares it before reporting success.

## Recovering from a corrupted cloud state

1. Open **Cloud & Backups** → pick the newest healthy backup → **Restore**.
2. If the page itself is broken, log in on another device — the cloud state and all
   backups are device-independent.
3. Worst case, download any backup file and import it into a different save slot.
