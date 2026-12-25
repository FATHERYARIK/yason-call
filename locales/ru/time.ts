import type { TimeWords } from '../en/time'

const plural = (n: number, one: string, few: string, many: string) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many }

const ru: TimeWords = {
  locale: 'ru-RU',
  length: (min) => min < 60 ? `${min} ${plural(min, 'минута', 'минуты', 'минут')}` : min % 60 ? `${Math.floor(min / 60)} ч ${min % 60} мин` : `${min / 60} ${plural(min / 60, 'час', 'часа', 'часов')}`,
  cities: {
    'Europe/Moscow': 'Москва', 'Europe/Kaliningrad': 'Калининград', 'Europe/Samara': 'Самара', 'Europe/Volgograd': 'Волгоград', 'Europe/Saratov': 'Саратов',
    'Europe/Astrakhan': 'Астрахань', 'Europe/Ulyanovsk': 'Ульяновск', 'Europe/Kirov': 'Киров', 'Europe/Simferopol': 'Симферополь', 'Asia/Yekaterinburg': 'Екатеринбург',
    'Asia/Omsk': 'Омск', 'Asia/Novosibirsk': 'Новосибирск', 'Asia/Barnaul': 'Барнаул', 'Asia/Tomsk': 'Томск', 'Asia/Krasnoyarsk': 'Красноярск',
    'Asia/Novokuznetsk': 'Новокузнецк', 'Asia/Irkutsk': 'Иркутск', 'Asia/Chita': 'Чита', 'Asia/Yakutsk': 'Якутск', 'Asia/Vladivostok': 'Владивосток',
    'Asia/Sakhalin': 'Южно-Сахалинск', 'Asia/Magadan': 'Магадан', 'Asia/Kamchatka': 'Камчатка', 'Europe/Chisinau': 'Кишинёв', 'Europe/Kyiv': 'Киев',
    'Europe/Kiev': 'Киев', 'Europe/Minsk': 'Минск', 'Europe/Bucharest': 'Бухарест', 'Europe/Riga': 'Рига', 'Europe/Vilnius': 'Вильнюс', 'Europe/Tallinn': 'Таллин',
    'Europe/Warsaw': 'Варшава', 'Europe/Berlin': 'Берлин', 'Europe/Paris': 'Париж', 'Europe/Madrid': 'Мадрид', 'Europe/Rome': 'Рим', 'Europe/Prague': 'Прага',
    'Europe/Vienna': 'Вена', 'Europe/Amsterdam': 'Амстердам', 'Europe/London': 'Лондон', 'Europe/Lisbon': 'Лиссабон', 'Europe/Belgrade': 'Белград',
    'Europe/Sofia': 'София', 'Europe/Athens': 'Афины', 'Europe/Istanbul': 'Стамбул', 'Asia/Nicosia': 'Никосия', 'Asia/Jerusalem': 'Иерусалим', 'Asia/Tbilisi': 'Тбилиси',
    'Asia/Yerevan': 'Ереван', 'Asia/Baku': 'Баку', 'Asia/Dubai': 'Дубай', 'Asia/Almaty': 'Алматы', 'Asia/Tashkent': 'Ташкент', 'Asia/Bishkek': 'Бишкек',
    'Asia/Bangkok': 'Бангкок', 'Asia/Makassar': 'Бали', 'Asia/Shanghai': 'Шанхай', 'Asia/Tokyo': 'Токио', 'America/New_York': 'Нью-Йорк', 'America/Chicago': 'Чикаго',
    'America/Denver': 'Денвер', 'America/Los_Angeles': 'Лос-Анджелес', 'America/Toronto': 'Торонто', UTC: 'UTC',
  },
}
export default ru
