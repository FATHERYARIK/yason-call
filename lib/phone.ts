/** Phone numbers: put into groups while they are typed, and checked by the same rules in the browser and on the server. */

// Code, sizes of the groups, countries. "=": a number there always has that many digits, so a shorter one is a slip.
// "44/7": numbers that start with 7 are grouped in their own way. A country that is not here gets groups of three
const PLANS = `1 334= US CA|7 3322= RU KZ|20 334 EG|27 234 ZA|30 334 GR|31 12222 NL|32 3222 BE|33 12222= FR|34 333= ES|36 234 HU|39 334 IT|40 333 RO|41 2322= CH|43 334 AT|44 244 GB|44/7 433|45 2222= DK|46 2322 SE|47 323= NO|48 333= PL|49 344 DE
51 333 PE|52 244 MX|55 254 BR|56 144 CL|57 334 CO|60 234 MY|61 333= AU|62 344 ID|63 334 PH|64 234 NZ|65 44 SG|66 234 TH|81 244 JP|82 244 KR|84 2322 VN|86 344 CN|90 3322= TR|91 55= IN|92 37 PK|94 234 LK
351 333= PT|353 234 IE|357 233 CY|358 234 FI|359 234 BG|370 323 LT|371 233 LV|372 44 EE|373 233= MD|374 233= AM|375 2322= BY|380 2322= UA|381 234 RS|382 233 ME|385 234 HR|386 233 SI|387 233 BA|389 233 MK|420 333= CZ|421 333= SK
852 44 HK|880 46 BD|886 333 TW|966 234 SA|971 234 AE|972 234 IL|974 44 QA|976 44= MN|992 2322= TJ|993 2222= TM|994 2322= AZ|995 3222= GE|996 333= KG|998 2322= UZ`
  .split(/[|\n]/).map((row) => {
    const [head, sizes, ...regions] = row.split(' '), [code, more = ''] = head.split('/'), groups = [...sizes.replace('=', '')].map(Number)
    return { code, more, groups, exact: sizes.endsWith('='), size: groups.reduce((a, b) => a + b), regions }
  })
/** every country code there is: one, two or three digits */
const CODE = /^(?:1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|\d{3})/
const onlyDigits = (s: string) => s.replace(/\D/g, '')

function split(digits: string) {
  const code = CODE.exec(digits)?.[0] ?? '', rest = digits.slice(code.length)
  const plan = code ? PLANS.filter((p) => p.code === code && rest.startsWith(p.more)).pop() : undefined
  return { code, rest, plan }
}
/** Without what is dialled only inside the country: +44 0 20… and +7 8 900… (no number after +7 begins with 78, 79, 88 or 89). */
function tidy(digits: string) {
  const n = split(digits)
  if (n.plan && n.code !== '39') n.rest = n.rest.replace(/^0+/, '')
  if (n.code === '7' && /^[78][89]/.test(n.rest)) n.rest = n.rest.slice(1)
  return n
}
function write({ code, rest, plan }: ReturnType<typeof split>) {
  const parts: string[] = []
  let from = 0
  for (const n of plan?.groups ?? [3, 3, 3, 3]) { if (from >= rest.length) break; parts.push(rest.slice(from, from += n)) }
  if (from < rest.length) parts.push(parts.pop() + rest.slice(from))
  return `+${code} ${parts.join(' ')}`
}

/** +79001234567 the way people write it: +7 900 123 45 67 */
export const showPhone = (phone: string) => (onlyDigits(phone) ? write(split(onlyDigits(phone))) : phone)

/** What is still to be typed, as lines: "+7 900" gives " ___ __ __". Only for countries where all numbers are of one length. */
export function phoneSlots(text: string) {
  const { code, rest, plan } = split(onlyDigits(text))
  return plan?.exact && rest.length < plan.size ? write({ code, rest: rest.padEnd(plan.size, '_'), plan }).slice(text.length) : ''
}

/** A whole number as +79001234567, or an empty string when it is not one. */
export function wholePhone(phone: string) {
  const { code, rest, plan } = tidy(onlyDigits(phone)), size = code.length + rest.length
  return code && code[0] !== '0' && size >= 8 && size <= 15 && (!plan?.exact || rest.length === plan.size) ? `+${code}${rest}` : ''
}

/** The country code a visitor most likely needs, by the browser's language. "en-US" is set all over the world, so it counts only in America. */
export function homeCode(language: string, tz: string) {
  try {
    const { region } = new Intl.Locale(language).maximize()
    return region === 'US' && !/^(America|Pacific)\//.test(tz) ? '' : PLANS.find((p) => p.regions.includes(region ?? ''))?.code ?? ''
  } catch { return '' }
}

/**
 * One change of the field: what it shows now and where the cursor stands. Letters go away; a number without a plus,
 * pasted or filled in by the browser, gets the code of `home`.
 */
export function typePhone(o: { raw: string; caret: number; before: string; home: string; forward?: boolean }): { text: string; caret: number; empty: boolean } {
  const plus = o.raw.lastIndexOf('+'), body = o.raw.slice(plus + 1)
  let digits = onlyDigits(body), after = onlyDigits(o.raw.slice(Math.max(o.caret, plus + 1))).length
  // a space was deleted: the person meant the digit next to it
  if (o.raw.length < o.before.length && digits === onlyDigits(o.before)) {
    const at = digits.length - after - (o.forward ? 0 : 1)
    if (at >= 0 && at < digits.length) { digits = digits.slice(0, at) + digits.slice(at + 1); if (o.forward) after-- }
  }
  if (plus < 0 && digits) {
    const home = PLANS.find((p) => p.code === o.home)
    if (digits.startsWith('00')) digits = digits.slice(2)
    else if (o.home === '7' && digits[0] === '8') digits = `7${digits.slice(1)}`
    else if (home && (digits[0] === '0' || (o.home === '7' && digits[0] === '9') || (digits.length >= 8 && !(digits.startsWith(home.code) && digits.length > home.size)))) digits = home.code + digits.replace(/^0+/, '')
  }
  const n = tidy(digits), most = n.plan?.exact ? n.plan.size : 15 - n.code.length
  // a whole number pasted after the offered code: the code is there twice
  if (n.plan?.exact && n.rest.length > most && o.raw.length - o.before.length >= most) n.rest = n.rest.startsWith(n.code) ? n.rest.slice(n.code.length) : n.code === '7' && n.rest[0] === '8' ? n.rest.slice(1) : n.rest
  if (!n.code) return { text: digits || plus >= 0 ? `+${digits}` : '', caret: digits.length + 1, empty: true }
  after = Math.min(n.rest.length, Math.max(0, after - Math.max(0, n.rest.length - most)))
  n.rest = n.rest.slice(0, most)
  const text = write(n)
  let caret = text.length
  for (let left = after; left > 0 && caret > 0; caret--) if (/\d/.test(text[caret - 1])) left--
  while (after && caret > 1 && text[caret - 1] === ' ') caret--
  return { text, caret, empty: !n.rest }
}
