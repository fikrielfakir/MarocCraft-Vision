import { create } from 'zustand';

import type { PickedImage } from '@/api/endpoints';
import type { SearchFilters, VisualSearchResponse } from '@/api/types';

export type UploadStatus = 'idle' | 'selected' | 'uploading' | 'processing' | 'success' | 'error';

interface SearchState {
  image: PickedImage | null;
  model: string | undefined; // undefined -> server default (MobileNetV2)
  filters: SearchFilters;
  status: UploadStatus;
  progress: number;
  result: VisualSearchResponse | null;
  error: string | null;
  select: (img: PickedImage | null) => void;
  setModel: (m: string | undefined) => void;
  setFilters: (f: SearchFilters) => void;
  patch: (p: Partial<SearchState>) => void;
}

export const useSearch = create<SearchState>((set) => ({
  image: null,
  model: undefined,
  filters: {},
  status: 'idle',
  progress: 0,
  result: null,
  error: null,
  select: (image) => set({ image, status: image ? 'selected' : 'idle', result: null, error: null, filters: {}, progress: 0 }),
  setModel: (model) => set({ model }),
  setFilters: (filters) => set({ filters }),
  patch: (p) => set(p),
}));
