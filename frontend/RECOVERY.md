# POE — Backups & Recovery runbook

Two things must be backed up. **RDS snapshots alone are not enough** — they do
NOT include the uploaded PDFs.

| What | Where it lives | How it's backed up |
|---|---|---|
| **Database** (filings, users, admins, security log…) | AWS RDS Postgres | RDS automated snapshots **+** `scripts/backup.sh` (pg_dump) |
| **Uploaded PDFs** | the EC2 server's disk at `UPLOAD_DIR` (e.g. `/home/ubuntu/poe-uploads-prod`) | `scripts/backup.sh` (tar.gz) **+** EBS volume snapshot |

---

## 1. Backup configuration

### A. Database — RDS automated backups (AWS console)
RDS → your DB → **Modify**:
- **Backup retention period:** set to **7–35 days** (longer = more recovery options).
- **Backup window:** a low-traffic time.
- This enables **point-in-time recovery (PITR)** — you can restore to any second within the retention window.

### B. Script backups (DB dump + PDFs) — on the server
`scripts/backup.sh` dumps the DB with `pg_dump` **and** archives `UPLOAD_DIR`.
Schedule it with cron (run on prod, and staging if you want):

```bash
# edit crontab
crontab -e
# add: daily at 02:30, keep 14 days, from the prod frontend dir
30 2 * * * cd /home/ubuntu/POE/frontend && RETAIN_DAYS=14 BACKUP_DIR=$HOME/poe-backups ./scripts/backup.sh >> $HOME/poe-backups/backup.log 2>&1
```

### C. Copy backups OFF the server (important)
A backup that only lives on the same server is lost if the server is lost.
Either:
- **EBS snapshots** of the volume holding `UPLOAD_DIR` (AWS Backup / scheduled), **or**
- uncomment the `aws s3 cp` lines at the end of `backup.sh` to push the dump + tar to an S3 bucket, **or**
- `rsync` `$HOME/poe-backups` to another host.

---

## 2. Retention policy (recommended)
- **RDS automated backups:** 14–35 days.
- **Script DB dumps + PDF archives:** 14 days on-server (`RETAIN_DAYS`), plus longer-lived copies off-server (e.g. keep weekly for 3 months).

---

## 3. Restore procedures

### Restore the DATABASE
**Option 1 — from a `pg_dump` file (portable):**
```bash
# into a FRESH/empty database (never test-restore over the live DB)
pg_restore --clean --if-exists --no-owner -d "postgresql://USER:PASS@HOST:5432/TARGET_DB" poe-db-YYYYMMDD-HHMMSS.dump
```

**Option 2 — from an RDS snapshot / point-in-time (AWS console):**
RDS → Snapshots → select → **Restore** (creates a NEW instance), **or**
RDS → your DB → **Actions → Restore to point in time**. Then repoint the app's
`DATABASE_URL` to the restored instance.

### Restore the UPLOADED PDFs
```bash
# extract the archive back to the uploads location
tar -xzf poe-uploads-YYYYMMDD-HHMMSS.tar.gz -C /path/that/contains/UPLOAD_DIR
# e.g. if UPLOAD_DIR=/home/ubuntu/poe-uploads-prod:
#   tar -xzf poe-uploads-*.tar.gz -C /home/ubuntu
```
(Or restore the EBS volume snapshot and re-attach.)

---

## 4. Restore VERIFICATION (do this regularly — a backup you haven't restored is a guess)
Monthly, prove the backups actually work:

1. **DB:** restore the latest `poe-db-*.dump` into a **throwaway** database and check it:
   ```bash
   createdb poe_restore_test
   pg_restore --no-owner -d poe_restore_test poe-db-LATEST.dump
   psql poe_restore_test -c "SELECT count(*) FROM filings; SELECT count(*) FROM users; SELECT max(created_at) FROM filings;"
   dropdb poe_restore_test        # clean up
   ```
   Confirm the counts look right and the latest `created_at` is recent.
2. **PDFs:** extract the latest `poe-uploads-*.tar.gz` to a temp dir and confirm the
   file count/size matches the live `UPLOAD_DIR`:
   ```bash
   mkdir /tmp/up_test && tar -xzf poe-uploads-LATEST.tar.gz -C /tmp/up_test
   ls /tmp/up_test/*/ | wc -l            # vs: ls $UPLOAD_DIR | wc -l
   ```
3. Record the date you verified. If a restore fails, fix the backup **before** you need it.

---

## 5. Recovery scenarios (what to do when…)

- **Accidental data change / deletion in the DB:** use RDS **point-in-time restore** to just before the change, verify, then repoint `DATABASE_URL`.
- **Server lost / rebuilt:** restore the DB (RDS snapshot or pg_dump) and restore the PDFs (tar or EBS snapshot) to the new server's `UPLOAD_DIR`, then redeploy the app.
- **DB corruption:** restore the latest good `pg_dump` into a fresh DB and repoint the app.
- Always restore into a **new/empty** target first and verify before switching the live app over.
