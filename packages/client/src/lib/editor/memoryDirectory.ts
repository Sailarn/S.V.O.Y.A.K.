import type { Directory, StoredFile } from '@/lib/editor/workingCopy';

function missing(name: string): DOMException {
  return new DOMException(`${name} is not there`, 'NotFoundError');
}

/** A `Directory` held in memory, for tests: what OPFS does, minus the disk. */
export function memoryDirectory(): Directory {
  const files = new Map<string, Blob>();
  const folders = new Map<string, Directory>();

  const fileHandle = (name: string): StoredFile => ({
    getFile: async () => new File([files.get(name) ?? new Blob([])], name),
    createWritable: async () => {
      const parts: (Blob | string)[] = [];
      return {
        write: async (data: Blob | string) => {
          parts.push(data);
        },
        close: async () => {
          files.set(name, new Blob(parts));
        },
      };
    },
  });

  return {
    getDirectoryHandle: async (name, options) => {
      const found = folders.get(name);
      if (found) return found;
      if (!options?.create) throw missing(name);
      const created = memoryDirectory();
      folders.set(name, created);
      return created;
    },
    getFileHandle: async (name, options) => {
      if (!files.has(name)) {
        if (!options?.create) throw missing(name);
        files.set(name, new Blob([]));
      }
      return fileHandle(name);
    },
    removeEntry: async (name) => {
      if (!files.delete(name) && !folders.delete(name)) throw missing(name);
    },
  };
}
