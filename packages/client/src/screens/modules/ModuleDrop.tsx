import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/core/Button';
import { Icon } from '@/components/core/Icon';
import { bundleFiles, droppedFiles } from '@/lib/modules/bundle';

/** Where the author brings the module the chat made: dragged onto it, a folder or a `.zip`,
 *  or picked with one of its two buttons. */
export function ModuleDrop({
  onFiles,
}: {
  onFiles: (files: Promise<Map<string, Uint8Array>>) => void;
}) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState(false);
  const folderInput = useRef<HTMLInputElement>(null);
  const zipInput = useRef<HTMLInputElement>(null);
  // React passes no `webkitdirectory` of its own: the folder picker is switched on here.
  useEffect(() => {
    if (folderInput.current) folderInput.current.webkitdirectory = true;
  }, []);
  const picked = (input: HTMLInputElement) => {
    onFiles(bundleFiles([...(input.files ?? [])]));
    input.value = '';
  };

  return (
    <section
      aria-label={t('moduleTest.drop')}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        // The entries last only as long as the drop event: taken now, read after.
        const entries = [...event.dataTransfer.items].flatMap((item) => {
          const entry = item.webkitGetAsEntry();
          return entry ? [entry] : [];
        });
        onFiles(droppedFiles(entries));
      }}
      className={`flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-6 text-center transition-colors duration-(--dur-fast) ease-out ${
        dragging ? 'border-accent bg-[#FFC53D0F]' : 'border-line bg-surface-1/40'
      }`}
    >
      <Icon name="folder-open" size={30} />
      <span className="text-fg-muted text-sm">{t('moduleTest.drop')}</span>
      <div className="flex flex-wrap justify-center gap-2">
        <Button icon="folder-open" onClick={() => folderInput.current?.click()}>
          {t('moduleTest.pickFolder')}
        </Button>
        <Button variant="secondary" onClick={() => zipInput.current?.click()}>
          {t('moduleTest.pickZip')}
        </Button>
      </div>
      <input
        ref={folderInput}
        type="file"
        multiple
        hidden
        aria-label={t('moduleTest.folder')}
        onChange={(event) => picked(event.target)}
      />
      <input
        ref={zipInput}
        type="file"
        accept=".zip"
        hidden
        aria-label={t('moduleTest.zip')}
        onChange={(event) => picked(event.target)}
      />
    </section>
  );
}
