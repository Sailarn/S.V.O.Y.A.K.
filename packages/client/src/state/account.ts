import { create } from 'zustand';
import { setLanguage } from '@/i18n';
import { detectLanguage, FALLBACK_LANGUAGE, isLanguage, type Language } from '@/i18n/languages';
import { ACCOUNT_KEY } from '@/state/accountKey';

/** No accounts (D-44): a profile is a name, an optional picture and a language, kept
 *  in this browser only. Private mode makes every storage call throw, so every read and
 *  write is guarded and the app works with no storage at all. */
export interface Account {
  name: string;
  pic: string | null;
  lang: Language;
}

export const NAME_MAX_LENGTH = 30;

export function readAccount(storage: Pick<Storage, 'getItem'>): Account | null {
  let raw: string | null;
  try {
    raw = storage.getItem(ACCOUNT_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const { name, pic, lang } = parsed as Record<string, unknown>;
    if (typeof name !== 'string' || name.trim() === '') return null;
    return {
      name: name.trim().slice(0, NAME_MAX_LENGTH),
      pic: typeof pic === 'string' && pic !== '' ? pic : null,
      lang: isLanguage(lang) ? lang : FALLBACK_LANGUAGE,
    };
  } catch {
    return null;
  }
}

export function writeAccount(storage: Pick<Storage, 'setItem'>, account: Account): void {
  try {
    storage.setItem(ACCOUNT_KEY, JSON.stringify(account));
  } catch {
    // A profile that cannot be saved is still a usable profile for this session.
  }
}

interface AccountState {
  account: Account | null;
  /** The language in use before a profile exists. */
  language: Language;
  save: (profile: Pick<Account, 'name' | 'pic'>) => void;
  /** Resolves once the app speaks it; nothing changes when its words will not load. */
  changeLanguage: (language: Language) => Promise<void>;
}

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createAccountState(initial: Account | null, fallback: Language) {
  return create<AccountState>((set, get) => ({
    account: initial,
    language: initial?.lang ?? fallback,
    save: ({ name, pic }) => {
      const account: Account = {
        name: name.trim().slice(0, NAME_MAX_LENGTH),
        pic,
        lang: get().language,
      };
      const store = storage();
      if (store) writeAccount(store, account);
      set({ account });
    },
    changeLanguage: async (language) => {
      try {
        await setLanguage(language);
      } catch {
        return;
      }
      const { account } = get();
      const next = account ? { ...account, lang: language } : null;
      if (next) {
        const store = storage();
        if (store) writeAccount(store, next);
      }
      set({ language, account: next });
    },
  }));
}

const store = storage();
const loaded = store ? readAccount(store) : null;

export const useAccount = createAccountState(
  loaded,
  loaded?.lang ?? detectLanguage(typeof navigator === 'undefined' ? [] : navigator.languages),
);
