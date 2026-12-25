# Обслуживание

[English version](../upkeep.md) · [К README](../../README.ru.md)

## Где лежат данные

В одной папке: в Docker это том `data`, без него `/opt/yason-call/data`.

| Файл | Что это |
| --- | --- |
| `calls.db` | Записи, настройки, история |
| `files/` | Логотип, фото и другие картинки |
| `secret.key` | Подписывает ссылки в отправленных письмах, шифрует пароль от почты |
| `backups/` | Копии базы за последние семь дней, их делает сам сервис |

Ещё два файла лежат рядом с кодом: `.env` и `livekit.yaml`. У кого есть эта папка, у того есть всё, поэтому храните копии в закрытом месте. Удалённый звонок исчезает из ежедневных копий через неделю.

## Копия

```sh
# с Docker
docker compose stop app
docker run --rm -v yason-call_data:/data -v "${PWD}:/out" busybox tar czf /out/yason-call-data.tar.gz -C /data .
docker compose start app

# без Docker
sudo systemctl stop yason-call
sudo tar czf yason-call-data.tar.gz -C /opt/yason-call/data .
sudo systemctl start yason-call
```

Перенесите архив, `.env` и `livekit.yaml` в другое место.

## Восстановление

Архив заменит всё, что сейчас есть в сервисе.

```sh
# с Docker
docker compose stop app
docker run --rm -v yason-call_data:/data -v "${PWD}:/in:ro" busybox sh -c 'rm -rf /data/* && tar xzf /in/yason-call-data.tar.gz -C /data'
docker compose start app

# без Docker
sudo systemctl stop yason-call
sudo sh -c 'rm -rf /opt/yason-call/data/*'
sudo tar xzf yason-call-data.tar.gz -C /opt/yason-call/data
sudo systemctl start yason-call
```

Чтобы вернуться к одной из ежедневных копий, поставьте её на место базы. Подставьте свою дату:

```sh
docker compose stop app
docker run --rm -u 1000:1000 -v yason-call_data:/data busybox sh -c 'rm -f /data/calls.db-wal /data/calls.db-shm && cp /data/backups/calls-2026-01-31.db /data/calls.db'
docker compose start app
```

## Обновление

Загляните в [CHANGELOG.md](../../CHANGELOG.md), сделайте копию, затем:

```sh
# с Docker
git pull
docker compose up -d --build

# без Docker
cd /opt/yason-call
sudo git pull
sudo npm ci
sudo npm run build
sudo systemctl restart yason-call
```

База обновится сама при запуске. Делайте это, когда никто не разговаривает.

## Забытый пароль

Команда создаёт новый пароль, показывает его и завершает вход на всех устройствах:

```sh
docker compose exec app node scripts/password.mjs                      # с Docker
cd /opt/yason-call && sudo -u yason-call node scripts/password.mjs      # без Docker
```

Затем смените его в админке: Настройки, Доступ.

## Другой сервер или другой домен

**Другой сервер.** Сделайте копию. На новом сервере скачайте код, положите рядом `.env` и `livekit.yaml`, впишите новый публичный адрес в `node_ip` в файле `livekit.yaml`, запустите сервис, как описано в разделе [Установка](install.md), и восстановите данные. Затем направьте домен на новый сервер.

**Другой домен.** Поменяйте `APP_URL` и `DOMAIN` в `.env`, а если веб-сервер свой, то и адрес в его настройке. Ссылки в уже отправленных письмах ведут на старый адрес: оставьте там на время перенаправление.

## Журнал

```sh
docker compose logs -f app livekit            # с Docker
sudo journalctl -f -u yason-call -u livekit    # без Docker
```

`https://call.example.com/api/health` отвечает `{"ok":true}`, пока сервис работает: дайте этот адрес своей системе наблюдения.

Входы тоже есть в журнале: `[login] in`, `[login] failed`, `[password] changed`, `[password] refused`, каждый с адресом, откуда пришёл запрос. Частые ошибки с одного адреса сервис останавливает сам.

## Удаление

`docker compose down` останавливает сервис и оставляет данные. `docker compose down -v` удаляет и данные, навсегда.
