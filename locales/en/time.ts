/** Dates, lengths and cities. */
const en = {
  /** how Intl writes dates: 26 December. Where the week starts on Sunday (Settings, Look) localeSunday is used, if there is one: December 26 */
  locale: 'en-GB', localeSunday: 'en-US',
  length: (min: number) => min < 60 ? `${min} min` : min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : min === 60 ? '1 hour' : `${min / 60} hours`,
  /** time zones: these come first in the list, by the names people know them by. The rest take the name of the zone itself */
  cities: {
    'Europe/London': 'London', 'Europe/Dublin': 'Dublin', 'America/New_York': 'New York', 'America/Chicago': 'Chicago', 'America/Denver': 'Denver',
    'America/Los_Angeles': 'Los Angeles', 'America/Toronto': 'Toronto', 'America/Sao_Paulo': 'São Paulo', 'Europe/Lisbon': 'Lisbon', 'Europe/Madrid': 'Madrid',
    'Europe/Paris': 'Paris', 'Europe/Amsterdam': 'Amsterdam', 'Europe/Berlin': 'Berlin', 'Europe/Rome': 'Rome', 'Europe/Warsaw': 'Warsaw', 'Europe/Athens': 'Athens',
    'Europe/Kyiv': 'Kyiv', 'Europe/Kiev': 'Kyiv', 'Europe/Istanbul': 'Istanbul', 'Europe/Moscow': 'Moscow', 'Asia/Dubai': 'Dubai', 'Asia/Kolkata': 'Kolkata',
    'Asia/Calcutta': 'Kolkata', 'Asia/Makassar': 'Bali', 'Asia/Singapore': 'Singapore', 'Asia/Shanghai': 'Shanghai', 'Asia/Tokyo': 'Tokyo', 'Australia/Sydney': 'Sydney',
    'Pacific/Auckland': 'Auckland',
  },
}
export type TimeWords = { locale: string; localeSunday?: string; length: (min: number) => string; cities: Record<string, string> }
export default en satisfies TimeWords as TimeWords
