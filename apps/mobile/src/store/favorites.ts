import { useMutation, useQueryClient } from '@tanstack/react-query';
import { create } from 'zustand';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import { prefsStorage } from '@/api/storage';
import { toast } from '@/components/Toast';

import { useAuth } from './auth';

const KEY = 'mcv.guestFavorites';

/** Guests keep favourites on the device; signed-in users on the server. */
interface GuestFavs { ids: number[]; load: () => Promise<void>; toggle: (id: number) => void }

export const useGuestFavorites = create<GuestFavs>((set, get) => ({
  ids: [],
  async load() {
    try { set({ ids: JSON.parse((await prefsStorage.get(KEY)) ?? '[]') }); } catch { set({ ids: [] }); }
  },
  toggle(id) {
    const ids = get().ids.includes(id) ? get().ids.filter((x) => x !== id) : [id, ...get().ids];
    set({ ids });
    prefsStorage.set(KEY, JSON.stringify(ids));
  },
}));

/**
 * Optimistic overrides for signed-in users: the heart flips immediately everywhere (lists, detail,
 * search results) without refetching every query, and rolls back if the server refuses.
 */
interface Overrides { map: Record<number, boolean>; set: (id: number, v: boolean | undefined) => void; clear: () => void }
export const useFavoriteOverrides = create<Overrides>((set) => ({
  map: {},
  set: (id, v) => set((s) => {
    const map = { ...s.map };
    if (v === undefined) delete map[id]; else map[id] = v;
    return { map };
  }),
  clear: () => set({ map: {} }),
}));

useAuth.subscribe((s, prev) => { if (s.user?.id !== prev.user?.id) useFavoriteOverrides.getState().clear(); });

export function useFavoriteToggle() {
  const user = useAuth((s) => s.user);
  const reloadUser = useAuth((s) => s.reloadUser);
  const guest = useGuestFavorites();
  const overrides = useFavoriteOverrides((s) => s.map);
  const setOverride = useFavoriteOverrides((s) => s.set);
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: ({ id, on }: { id: number; on: boolean }) => (on ? Api.addFavorite(id) : Api.removeFavorite(id)),
    onMutate: ({ id, on }) => {
      const previous = useFavoriteOverrides.getState().map[id];
      setOverride(id, on);
      return { previous };
    },
    onError: (error, { id }, ctx) => {
      setOverride(id, ctx?.previous);
      toast(errorMessage(error), 'error');
    },
    onSuccess: (_d, { on }) => {
      toast(on ? 'Ajouté à vos favoris' : 'Retiré de vos favoris', 'success');
      queryClient.invalidateQueries({ queryKey: ['favorites'] });
      reloadUser().catch(() => undefined); // keeps the profile counter in sync
    },
  });

  const isFavorite = (id: number, serverValue: boolean) =>
    (user ? overrides[id] ?? serverValue : guest.ids.includes(id));

  return {
    isFavorite,
    toggle: (id: number, current: boolean) => {
      if (user) { mutation.mutate({ id, on: !current }); return; }
      guest.toggle(id);
      toast(current ? 'Retiré de vos favoris' : 'Ajouté à vos favoris (sur cet appareil)', 'success');
    },
  };
}
