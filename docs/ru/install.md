# Установка

[English version](../install.md) · [К README](../../README.ru.md)

- [Что понадобится](#что-понадобится)
- [С Docker](#с-docker)
- [С Docker рядом с другим веб-сервером](#с-docker-рядом-с-другим-веб-сервером)
- [Без Docker](#без-docker)
- [На своём компьютере](#на-своём-компьютере)
- [За Cloudflare и с IPv6](#за-cloudflare-и-с-ipv6)
- [Настройки в .env](#настройки-в-env)

## Что понадобится

- Сервер на Linux с публичным адресом IPv4. Памяти хватит 2 ГБ: сборка требует больше, чем сама работа.
- Отдельный домен или поддомен, например `call.example.com`, с записью A на адрес сервера. Путь вида `example.com/call` не поддерживается.
- Открытые порты: и в защите самого сервера, и в панели хостинга, если она там есть.

| Порт | Для чего |
| --- | --- |
| `80/tcp`, `443/tcp` | Сайт и его сертификат |
| `7882/udp` | Звук и картинка |
| `7881/tcp` | Звук и картинка там, где закрыт UDP |

Без HTTPS не обойтись: браузеры дают камеру и микрофон только защищённым страницам.

## С Docker

1. Скачайте код и создайте настройки. Команда запишет `.env` и `livekit.yaml` с новыми случайными ключами и покажет код установки.

   ```sh
   git clone https://github.com/FATHERYARIK/yason-call.git
   cd yason-call
   docker run --rm -v "${PWD}:/app" -w /app -u "$(id -u):$(id -g)" node:22-slim node scripts/init.mjs https://call.example.com
   ```

   Адрес сервера она узнаёт по домену. Если домен ещё не направлен на сервер или стоит за прокси, укажите адрес сами: `--ip 203.0.113.7`.

2. Запустите. Сертификат выпустится сам.

   ```sh
   docker compose up -d --build
   ```

3. Откройте `https://call.example.com/setup`, введите код установки и создайте аккаунт. Код есть и в `.env`, в строке `SETUP_CODE`.

4. Пройдите шаги, которые покажет админка: название и логотип, расписание, почта. Затем запишитесь на звонок сами к себе и зайдите в него с телефона через мобильную сеть: так вы проверите порты.

## С Docker рядом с другим веб-сервером

Порты 80 и 443 заняты nginx или другим веб-сервером? Пусть он передаёт запросы этому сервису.

1. Сделайте шаг 1 из предыдущего раздела.
2. Добавьте строку в `.env`. Тогда сервис слушает только внутри сервера, а Caddy не запускается.

   ```sh
   echo "COMPOSE_FILE=docker-compose.yml:deploy/behind-nginx.yml" >> .env
   docker compose up -d --build
   ```

3. Получите сертификат и включите сайт в nginx:

   ```sh
   sudo certbot certonly --nginx -d call.example.com
   sed 's/call\.example\.com/ВАШ.ДОМЕН/g' deploy/nginx.conf | sudo tee /etc/nginx/sites-available/yason-call.conf > /dev/null
   sudo ln -s /etc/nginx/sites-available/yason-call.conf /etc/nginx/sites-enabled/
   sudo nginx -t && sudo systemctl reload nginx
   ```

4. Откройте `/setup`, как описано выше.

Если пишете настройку веб-сервера сами:
- `/rtc` с поддержкой WebSocket отправляйте в LiveKit на порт 7880, всё остальное в сервис на порт 3000;
- на `/api/livekit` и `/api/tick` отвечайте 404: они нужны только самому сервису;
- всегда записывайте в `X-Real-IP` адрес посетителя: по нему считаются ограничения на число попыток;
- не открывайте порты 3000 и 7880 наружу.

## Без Docker

Нужны Node.js 22.13 или новее, nginx с certbot и git. Команды приведены для Debian и Ubuntu.

1. Код и настройки:

   ```sh
   sudo git clone https://github.com/FATHERYARIK/yason-call.git /opt/yason-call
   cd /opt/yason-call
   sudo npm ci
   sudo npm run build
   sudo node scripts/init.mjs https://call.example.com --plain
   ```

2. Пользователь для сервиса, папка для данных и право читать настройки:

   ```sh
   sudo useradd --system --shell /usr/sbin/nologin yason-call
   sudo install -d -o yason-call -g yason-call -m 700 data
   sudo chown yason-call .env
   ```

3. LiveKit, сервер видеосвязи. Для сервера на ARM возьмите файл `linux_arm64`.

   ```sh
   curl -L https://github.com/livekit/livekit/releases/download/v1.14.1/livekit_1.14.1_linux_amd64.tar.gz | sudo tar xz -C /usr/local/bin livekit-server
   sudo useradd --system --shell /usr/sbin/nologin livekit
   sudo install -D -o root -g livekit -m 640 livekit.yaml /etc/livekit/livekit.yaml
   ```

4. Запустите оба сервиса. У обоих ограничена память, а у LiveKit ещё и процессор, поэтому звонки не положат сервер, на котором работают другие сайты.

   ```sh
   sudo cp deploy/yason-call.service deploy/livekit.service /etc/systemd/system/
   sudo systemctl daemon-reload
   sudo systemctl enable --now livekit yason-call
   curl http://127.0.0.1:3000/api/health
   ```

   Ответ: `{"ok":true}`. Если Node.js лежит не в `/usr/bin/node`, поправьте путь в `yason-call.service`.

5. Сертификат и nginx: шаг 3 [предыдущего раздела](#с-docker-рядом-с-другим-веб-сервером). Затем откройте `https://call.example.com/setup`.

## На своём компьютере

Чтобы осмотреться до аренды сервера. Нужен Docker, адрес будет `https://localhost`.

```sh
git clone https://github.com/FATHERYARIK/yason-call.git
cd yason-call
docker run --rm -v "${PWD}:/app" -w /app node:22-slim node scripts/init.mjs https://localhost
docker compose up -d --build
```

Откройте `https://localhost/setup`. Браузер предупредит о сертификате: он сделан на месте, поэтому согласитесь продолжить. Звонки работают между двумя окнами этого компьютера, с другими людьми не получится. В Windows выполняйте команды в PowerShell.

Удалить вместе с данными: `docker compose down -v`.

## За Cloudflare и с IPv6

В двух случаях все посетители выглядят как один и делят общие ограничения на число попыток, в том числе на вход в админку:

- **За Cloudflare или другой CDN** веб-сервер должен брать настоящий адрес у неё: `set_real_ip_from` и `real_ip_header CF-Connecting-IP` в nginx, `trusted_proxies` в Caddy. Звонки идут мимо CDN, им нужен собственный адрес сервера: передайте его в `init.mjs` через `--ip`.
- **IPv6 и Docker.** Если в Docker не включён IPv6, посетители с IPv6 приходят с адреса самого Docker. Включите его там или не добавляйте домену запись AAAA.

## Настройки в .env

Всё нужное заполняет `init.mjs`, остальное настраивается в админке. После изменений выполните `docker compose up -d` или `sudo systemctl restart yason-call`.

| Имя | Значение |
| --- | --- |
| `APP_URL` | Публичный адрес без косой черты в конце |
| `DOMAIN` | То же без `https://`, для Caddy |
| `SETUP_CODE` | Спрашивается один раз, при создании аккаунта. Пусто: код создаётся при запуске и пишется в журнал |
| `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | Та же пара, что в `livekit.yaml` |
| `LIVEKIT_URL` | Как сервис обращается к LiveKit. В Docker задаётся само |
| `LIVEKIT_PUBLIC_URL` | Как к LiveKit обращается браузер. Пусто: тот же домен |
| `HOSTNAME`, `PORT` | Где слушает сервис |
| `DATA_DIR` | Записи, настройки и картинки |
| `ADMIN_LANG` | На каком языке открывается админка, `en` или `ru`. Пусто: главный язык страниц |
| `APP_SECRET` | Подписывает ссылки гостей, от 32 знаков. Пусто: создаётся один раз и хранится в папке с данными |
| `SMTP_URL`, `MAIL_FROM` | Почта, если не хотите настраивать её в админке: см. [Почта](mail.md) |
| `SSO_URL`, `SSO_SECRET`, `SSO_NAME` | См. [Один вход для двух сайтов](sso.md) |
