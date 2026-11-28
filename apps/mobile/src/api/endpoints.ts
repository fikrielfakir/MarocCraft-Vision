import { Platform } from 'react-native';

import { api, TIMEOUTS } from './client';
import type {
  AdminProduct, AIModelInfo, Artisan, ArtisanDetail, AuthResponse, Category, Dashboard, EvaluationRun, Facets,
  FormOptions, HomeData, Paginated, Product, ProductDetail, SearchFilters, User, VisualSearchResponse,
} from './types';

export interface PickedImage {
  uri: string; mimeType?: string | null; fileName?: string | null; file?: Blob; width?: number; height?: number;
}

/** Builds a multipart part that works on native (uri object) and web (Blob). */
async function imagePart(image: PickedImage): Promise<any> {
  const name = image.fileName || 'photo.jpg';
  const type = image.mimeType || 'image/jpeg';
  if (Platform.OS === 'web') {
    const blob = image.file ?? (await (await fetch(image.uri)).blob());
    return new File([blob], name, { type: blob.type || type });
  }
  return { uri: image.uri, name, type };
}

const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };

export const Api = {
  home: () => api.get<HomeData>('/home/').then((r) => r.data),
  categories: () => api.get<Category[]>('/categories/').then((r) => r.data),
  products: (params: Record<string, string | number | undefined>) =>
    api.get<Paginated<Product>>('/products/', { params }).then((r) => r.data),
  random: (n = 12) => api.get<{ count: number; categories: number; results: Product[] }>('/products/random/', { params: { n } })
    .then((r) => r.data),
  facets: (params: Record<string, string | undefined>) => api.get<Facets>('/products/facets/', { params }).then((r) => r.data),
  product: (id: number | string) => api.get<ProductDetail>(`/products/${id}/`).then((r) => r.data),
  similar: (id: number | string) =>
    api.get<{ results: { product: Product; visual_similarity: number }[] }>(`/products/${id}/similar/`).then((r) => r.data),
  artisans: (search?: string) =>
    api.get<Paginated<Artisan>>('/artisans/', { params: { search: search || undefined } }).then((r) => r.data),
  artisan: (id: number | string) => api.get<ArtisanDetail>(`/artisans/${id}/`).then((r) => r.data),
  models: () => api.get<AIModelInfo[]>('/search/models/').then((r) => r.data),

  /** Visual (image), text (q) or combined search — cahier EF-M11 / EF-M19. */
  async visualSearch(image: PickedImage | null, opts: {
    model?: string; filters?: SearchFilters; q?: string; onUpload?: (p: number) => void; signal?: AbortSignal;
  }) {
    const form = new FormData();
    if (image) form.append('image', await imagePart(image));
    if (opts.q?.trim()) form.append('q', opts.q.trim());
    if (opts.model) form.append('model', opts.model);
    Object.entries(opts.filters ?? {}).forEach(([k, v]) => v && form.append(k, v));
    const res = await api.post<VisualSearchResponse>('/search/visual/', form, {
      ...multipart,
      timeout: TIMEOUTS.search,
      signal: opts.signal,
      onUploadProgress: (e) => e.total && opts.onUpload?.(e.loaded / e.total),
    });
    return res.data;
  },

  // auth
  login: (email: string, password: string) => api.post<AuthResponse>('/auth/login/', { email, password }).then((r) => r.data),
  register: (email: string, password: string, display_name: string) =>
    api.post<AuthResponse>('/auth/register/', { email, password, display_name }).then((r) => r.data),
  refresh: (refresh: string) => api.post<{ access: string; refresh?: string }>('/auth/refresh/', { refresh }).then((r) => r.data),
  logout: (refresh: string) => api.post('/auth/logout/', { refresh }),
  me: () => api.get<User>('/users/me/').then((r) => r.data),

  // favourites (authenticated)
  favorites: () => api.get<{ count: number; results: Product[] }>('/favorites/').then((r) => r.data),
  addFavorite: (productId: number) => api.post('/favorites/', { product_id: productId }),
  removeFavorite: (productId: number) => api.delete(`/favorites/${productId}/`),

  // administration
  dashboard: () => api.get<Dashboard>('/admin/dashboard/').then((r) => r.data),
  formOptions: () => api.get<FormOptions>('/admin/form-options/').then((r) => r.data),
  adminProducts: () => api.get<Paginated<AdminProduct>>('/admin/products/', { params: { page_size: 100 } }).then((r) => r.data),
  createProduct: (body: Record<string, unknown>) => api.post<AdminProduct>('/admin/products/', body).then((r) => r.data),
  async uploadProductImage(productId: number, image: PickedImage, isPrimary: boolean) {
    const form = new FormData();
    form.append('image', await imagePart(image));
    form.append('is_primary', String(isPrimary));
    return api.post<{ id: number; index_status: string; duplicate?: boolean }>(
      `/admin/products/${productId}/images/`, form, { ...multipart, timeout: TIMEOUTS.upload }).then((r) => r.data);
  },
  reindexProduct: (id: number) => api.post(`/admin/products/${id}/reindex/`),
  evaluationSummary: (dataset = 'v1') =>
    api.get<{ dataset_version: string; runs: EvaluationRun[] }>('/admin/evaluation-runs/summary/', { params: { dataset } })
      .then((r) => r.data),
  startEvaluation: (model: string, dataset_version = 'v1') =>
    api.post<EvaluationRun>('/admin/evaluation-runs/', { model, dataset_version }, { timeout: TIMEOUTS.evaluation }).then((r) => r.data),
};
