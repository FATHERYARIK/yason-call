# Виджет

[English version](../widget.md) · [К README](../../README.ru.md)

Запись на вашем собственном сайте. На странице **Виджет** в админке есть готовый код с предпросмотром: выберите вид, тему и язык, скопируйте и вставьте.

## Виды

```html
<!-- внутри страницы -->
<div data-yason-call="inline"></div>

<!-- в окне, по кнопке или ссылке -->
<a href="https://call.example.com" data-yason-call="popup">Записаться на звонок</a>

<!-- один раз на страницу, сколько бы ни было кнопок -->
<script src="https://call.example.com/embed.js" async></script>
```

Если скрипт не загрузится, ссылка всё равно откроет страницу записи.

Там, где скрипты вставлять нельзя, подойдёт обычная рамка. Её высота задаётся вручную:

```html
<iframe src="https://call.example.com/embed" style="width:100%;height:820px;border:0;color-scheme:light"></iframe>
```

## Настройки

| Атрибут | Что делает |
| --- | --- |
| `data-theme` | `light` или `dark`; без него тема как на устройстве посетителя |
| `data-lang` | `ru` или `en`; без него язык посетителя |
| `data-duration` | заранее выбранная длительность в минутах |
| `data-name`, `data-email`, `data-comment` | заполняют форму |

В обычной рамке те же слова пишутся в адресе: `/embed?theme=dark&lang=ru&duration=30`.

## Из своего кода

```js
// открыть окно
yasonCall.open({ theme: 'dark', lang: 'ru' })

// кто-то записался: цель для вашей аналитики
document.addEventListener('yason-call:booked', () => { /* … */ })
```

## Где его можно показывать

По умолчанию на любом сайте. Чтобы разрешить только свои, перечислите их на странице «Виджет», по одному в строке: `https://example.com`. Поддомен считается отдельным сайтом: `https://www.example.com`.

Если на вашем сайте есть Content Security Policy, разрешите адрес сервиса в `script-src` и `frame-src`.
