import { createContext, useContext } from 'react';
import type { People, Share } from './people';

export interface Sharing {
  /** Null while it loads, `false` when it did not load. */
  people: People | null | false;
  /** Whether the person owns a project, so that there is something to share. */
  available: boolean;
  refresh: () => Promise<void>;
  /** Answers the address of the link. It cannot be asked for again. */
  invite: (share: Share) => Promise<string>;
  change: (id: string, share: Pick<Share, 'role' | 'scope'>) => Promise<void>;
  /** Ends the access of a person, or cancels a link. False when another owner
   *  still shares with them. */
  stop: (id: string) => Promise<boolean>;
}

const none: Sharing = {
  people: null,
  available: false,
  refresh: async () => undefined,
  invite: async () => '',
  change: async () => undefined,
  stop: async () => true,
};

export const PeopleContext = createContext<Sharing>(none);

export const usePeople = () => useContext(PeopleContext);
