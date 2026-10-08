import { XMLBuilder, XMLParser } from 'fast-xml-parser';
import { PackParseError, SUPPORTED_FORMAT } from '../parse.ts';
import { asNode, PACK_PARSER_OPTIONS } from '../xmlNode.ts';
import { upgradeLegacyPack } from './upgrade.ts';

/** The namespace SIGame writes format-5 packs in. */
export const SIQ_NAMESPACE = 'https://github.com/VladimirKhil/SI/blob/master/assets/siq_5.xsd';

const DECLARATION = '<?xml version="1.0" encoding="utf-8"?>';

/** An old pack's `content.xml` (format below 5) written as format 5, converted the way the
 *  game converts it while reading (D-104). For the editor, which keeps and saves the
 *  converted pack (D-114); not lossless, by design. */
export function upgradeLegacyXml(xml: string): string {
  const document = asNode(new XMLParser(PACK_PARSER_OPTIONS).parse(xml));
  const pack = asNode(document?.package);
  if (!pack) throw new PackParseError('content.xml has no <package> element');

  const upgraded = {
    ...upgradeLegacyPack(pack),
    '@version': String(SUPPORTED_FORMAT),
    '@xmlns': SIQ_NAMESPACE,
  };
  const builder = new XMLBuilder({
    ...PACK_PARSER_OPTIONS,
    format: true,
    indentBy: '  ',
    suppressEmptyNode: true,
  });
  return `${DECLARATION}\n${builder.build({ package: upgraded })}`;
}
