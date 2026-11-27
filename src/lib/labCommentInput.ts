/** Format errors never consume profanity warnings. Russian and Kazakh alphabets. */
export function labCommentInputError(text: string): string | null {
  if (/\p{N}/u.test(text)) return 'В комментариях нельзя использовать числа.'
  if (/[^А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі\s.,!?;:«»„“”"()—–…-]/u.test(text)) return 'Пишите только на русском или казахском языке кириллицей.'
  const words = text.normalize('NFKC').toLowerCase().replace(/ё/g, 'е').match(/[а-яәғқңөұүһі]+/gu) ?? []
  if (new Set(words).size !== words.length) return 'Уберите повторяющиеся слова.'
  if (!words.length) return 'Введите текст комментария.'
  return null
}
