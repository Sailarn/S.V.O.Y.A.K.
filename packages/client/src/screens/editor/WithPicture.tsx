import { type ContentItemView, mediaPath } from '@svoyak/siq/document';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { usePackFileUrl } from '@/screens/editor/media';

type Draw = (url: string) => ReactNode;

function PackPicture({ name, children }: { name: string; children: Draw }) {
  const { t } = useTranslation();
  const { url, missing } = usePackFileUrl(mediaPath('image', name));
  if (missing) {
    return <p className="text-amber-300 text-sm">{t('editor.question.missingFile', { name })}</p>;
  }
  return url ? children(url) : <p className="text-fg-muted text-sm">{name}</p>;
}

/** Draws with a picture's address, once it is there: the pack's own file, or its link. */
export function WithPicture({ picture, children }: { picture: ContentItemView; children: Draw }) {
  if (!picture.inPack) return children(picture.value);
  return <PackPicture name={picture.value}>{children}</PackPicture>;
}
