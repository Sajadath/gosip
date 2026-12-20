# Gosip operations

Use one running server per SQLite volume. Stop the old instance before upgrading.
On Windows a running Node process can lock the Prisma engine. After stopping it,
run npm ci, npm run db:generate and npm run db:push before npm run dev.
For production run npm run build and npm start. Docker runs schema sync on startup.
Never accept a destructive schema change without a migration and a verified backup.

## Moving servers

1. Pause user activity, including uploads, on the source. In /admin choose Export backup.
   The SQLite snapshot uses VACUUM INTO. Media is copied separately, so don't modify
   it while exporting. Keep roughly twice the dataset size free on that volume.
2. Protect the .tar.gz like a database: it is compressed, NOT encrypted. It contains
   credentials (password hashes, session records, push keys), messages, profiles,
   boards, clip libraries and the uploads, rooms, avatars and backgrounds directories.
   Server environment settings, browser drafts and prior backups are not included.
3. Deploy the same or a compatible newer version. Configure server secrets separately.
   DATABASE_URL must resolve to gosip.db in GOSIP_DATA_DIR. Configure persistent storage,
   request size limits and proxy timeouts for the archive size. Use only trusted archives.
4. On the destination, open Admin > Backup. Drop the archive or choose Browse files.
   Import checks paths, file checksums, SQLite integrity and references before staging.
   The default unpacked size limit is 100 GiB or 80% of available storage, whichever
   is smaller. GOSIP_RESTORE_LIMIT overrides the byte limit.
5. After verification, choose Apply Restore Now and confirm. The server stays running.
   Users see restore progress until the new database is accessible. Sessions absent
   from the restored backup require sign-in. Check users, media and chats
   before reopening traffic. Keep the source and original archive until verified.
   Browsers may need to enable push again on a different origin.

The staged directory is .verified. Applying the restore validates it again, runs Prisma
schema sync on the staged copy and moves the old data into .before-<timestamp>.
A failed schema migration leaves the live dataset in place. If interrupted during
a move, .restoring blocks startup and contains the previous directory path.
Stop all writers, preserve both sets and inspect the directories before recovery.
To roll back a completed restore, stop Gosip, move the current database and its
sidecars and media directories aside and return the previous set from .before-*.
Do not mix WAL files or merge media trees. Remove old copies only after verification.

## Compatibility

Version 1 snapshots include all SQLite tables without enumerating their columns.
Ordinary new tables and nullable/defaulted columns can be added on restore. Renames,
required fields without defaults, splits and storage layout changes require an
explicit staged migration in scripts/prepare.mjs before schema sync. Extend roots
and the versioned reader for new disk locations. Keep older readers and add fixtures.
No automatic downgrade or data-loss override is supported.

Run node --test scripts/backup.test.mjs and, after a production build,
node --test scripts/features.test.mjs against disposable databases.

## Settings

Registration defaults to open. Admin only disables public signup. Create reusable,
case-sensitive codes in Admin > Registration, then choose Invite only. An existing
GOSIP_INVITE_CODE is imported once. Disabling all codes blocks invite-only signup.
Invite codes and creator records are included in backups. Health samples are held
in memory for up to one hour and reset on process restart. Set GOSIP_PUSH_CONTACT to an operator mailto: address.
Background push requires HTTPS (or localhost), permission and browser push services.
Push keys are generated locally on first use. Notifications contain no message body.
The GIF and sticker libraries use user uploads, not a third-party search service.
