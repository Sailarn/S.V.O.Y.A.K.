import { FullScreenView } from '@/components/feedback/FullScreenView';

/** A picture at the size it really is, over everything else (`FullScreenView`). */
export function Lightbox({
  source,
  alt,
  onClose,
}: {
  source: string;
  alt: string;
  onClose: () => void;
}) {
  return (
    <FullScreenView label={alt} onClose={onClose}>
      <img src={source} alt={alt} className="max-h-full max-w-full object-contain" />
    </FullScreenView>
  );
}
