# Upkeep

[Русская версия](ru/upkeep.md) · [Back to README](../README.md)

## Where the data is

In one folder: the `data` volume with Docker, `/opt/yason-call/data` without it.

| File | What it is |
| --- | --- |
| `calls.db` | Bookings, settings, history |
| `files/` | Logo, photo and other pictures |
| `secret.key` | Signs the links in letters already sent, encrypts the mail password |
| `backups/` | A copy of the database for each of the last seven days, made by the service itself |

Two more files are next to the code: `.env` and `livekit.yaml`. Whoever has the folder has everything, so keep copies private. A deleted call is gone from the daily copies after a week.

## Backup

```sh
# with Docker
docker compose stop app
docker run --rm -v yason-call_data:/data -v "${PWD}:/out" busybox tar czf /out/yason-call-data.tar.gz -C /data .
docker compose start app

# without Docker
sudo systemctl stop yason-call
sudo tar czf yason-call-data.tar.gz -C /opt/yason-call/data .
sudo systemctl start yason-call
```

Copy the archive, `.env` and `livekit.yaml` to another place.

## Restoring

The archive replaces everything that is in the service now.

```sh
# with Docker
docker compose stop app
docker run --rm -v yason-call_data:/data -v "${PWD}:/in:ro" busybox sh -c 'rm -rf /data/* && tar xzf /in/yason-call-data.tar.gz -C /data'
docker compose start app

# without Docker
sudo systemctl stop yason-call
sudo sh -c 'rm -rf /opt/yason-call/data/*'
sudo tar xzf yason-call-data.tar.gz -C /opt/yason-call/data
sudo systemctl start yason-call
```

To go back to one of the daily copies, put it in place of the database. Put your own date in:

```sh
docker compose stop app
docker run --rm -u 1000:1000 -v yason-call_data:/data busybox sh -c 'rm -f /data/calls.db-wal /data/calls.db-shm && cp /data/backups/calls-2026-01-31.db /data/calls.db'
docker compose start app
```

## Update

Look into [CHANGELOG.md](../CHANGELOG.md), make a backup, then:

```sh
# with Docker
git pull
docker compose up -d --build

# without Docker
cd /opt/yason-call
sudo git pull
sudo npm ci
sudo npm run build
sudo systemctl restart yason-call
```

The database is brought up to date at the start. Do it when no call is going on.

## A forgotten password

The command makes a new password, prints it, and signs out every device:

```sh
docker compose exec app node scripts/password.mjs                      # with Docker
cd /opt/yason-call && sudo -u yason-call node scripts/password.mjs      # without Docker
```

Then change it in the admin: Settings, Access.

## Another server or another domain

**Another server.** Make a backup. On the new server get the code, put `.env` and `livekit.yaml` next to it, write the new public address into `node_ip` in `livekit.yaml`, start the service as in [Installation](install.md) and restore the data. Then point the domain at the new server.

**Another domain.** Change `APP_URL` and `DOMAIN` in `.env`, and the address in the web server config if it is your own. Links in letters already sent lead to the old address: keep a redirect there for a while.

## Logs

```sh
docker compose logs -f app livekit            # with Docker
sudo journalctl -f -u yason-call -u livekit    # without Docker
```

`https://call.example.com/api/health` answers `{"ok":true}` while the service works: give this address to your monitoring.

Sign-ins are in the log too: `[login] in`, `[login] failed`, `[password] changed`, `[password] refused`, each with the address it came from. Many failures from one address are cut off by the service itself.

## Removing

`docker compose down` stops the service and keeps the data. `docker compose down -v` deletes the data as well, for good.
