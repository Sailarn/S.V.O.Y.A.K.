/** SIQuester's pack languages (`StorageContextViewModel.Languages`), with Ukrainian first:
 *  the codes it writes, each named in its own language as SIQuester names them (D-124). */
const LANGUAGES: readonly { value: string; label: string }[] = [
  { value: 'uk-UA', label: 'Українська' },
  { value: 'ru-RU', label: 'Русский' },
  { value: 'en-US', label: 'English' },
  { value: 'sr-RS', label: 'Srpski' },
  { value: 'uz', label: "O'zbek" },
];

/** The choices for a pack's language: none, the list, SIQuester's "other", and a code the
 *  pack already carries that the list hasn't got, kept as written. */
export function languageOptions(
  current: string,
  words: { none: string; other: string },
): { value: string; label: string }[] {
  const options = [
    { value: '', label: words.none },
    ...LANGUAGES,
    { value: 'other', label: words.other },
  ];
  return options.some((option) => option.value === current)
    ? options
    : [...options, { value: current, label: current }];
}
