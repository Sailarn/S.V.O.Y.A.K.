const QUOTE = '"';
const SEPARATOR = ',';

/** One line of a CSV file as its fields: commas split them, except inside quotes, where a
 *  doubled quote is a quote. */
export function csvFields(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (quoted && char === QUOTE && line[index + 1] === QUOTE) {
      field += QUOTE;
      index += 1;
    } else if (char === QUOTE) {
      quoted = !quoted;
    } else if (char === SEPARATOR && !quoted) {
      fields.push(field);
      field = '';
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields;
}
