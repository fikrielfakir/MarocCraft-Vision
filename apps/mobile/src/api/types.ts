/** Types mirroring the Django REST serializers in apps/backend (one serializers.py per domain app). */

export interface CategoryMini { id: number; name: string; slug: string; icon: string }
export interface Category extends CategoryMini { cover_url: string | null; parent: number | null; product_count?: number }

export interface ArtisanMini {
  id: number; name: string; slug: string; craft: string; city: string; initials: string;
  is_verified: boolean; photo_url: string | null;
}

export interface Artisan extends ArtisanMini {
  rating: string; reviews_count: number; creations_count: number; is_featured: boolean;
}

export interface ArtisanDetail extends Artisan {
  biography: string; years_experience: number; contact_email: string; contact_phone: string; products: Product[];
}

export interface ProductImage {
  id: number; url: string; thumbnail_url?: string; is_primary: boolean; position: number; index_status: string;
}

export interface Product {
  id: number; name: string; slug: string; category: CategoryMini; artisan: ArtisanMini | null;
  subcategory: string; brand: string; stock: number;
  price_mad: string; region: string; image_url: string | null; thumbnail_url: string | null; is_favorite: boolean; tags: string[];
}

export interface ProductDetail extends Product {
  description: string; materials: string; images: ProductImage[]; status: string; created_at: string;
}

export interface Paginated<T> { count: number; next: string | null; previous: string | null; results: T[] }

export interface HomeData {
  categories: Category[]; inspirations: Product[]; featured_artisan: Artisan | null; catalog_size: number;
}

export interface Facets {
  count: number;
  categories: { category_id: number; category__name: string; count: number }[];
  regions: { region: string; count: number }[];
  price: { min: string | null; max: string | null };
  brands: { brand: string; count: number }[];
  subcategories: { subcategory: string; count: number }[];
  in_stock: number;
}

export interface SearchFilters {
  category?: string; subcategory?: string; brand?: string; price_max?: string; region?: string; in_stock?: string;
}

export type SearchReason = 'no_relevant_result' | 'empty_catalog' | null;

export interface VisualSearchResponse {
  query_id: string | null;
  mode: 'visual' | 'text' | 'hybrid';
  reason: SearchReason;
  model: { name: string; version: string } | null;
  search: { returned_count: number; top_k: number; duration_ms: number; inference_ms: number; filters: SearchFilters };
  analysis: {
    predicted_category: { id: number; name: string; slug: string; confidence: number } | null;
    dominant_colors: string[];
  } | null;
  results: SearchHit[];
  /** Closest products when nothing passed the similarity threshold (reason = no_relevant_result). */
  nearest?: SearchHit[];
}

export interface AIModelInfo {
  version: string; name: string; embedding_dimension: number; description: string;
  indexed_images: number; catalog_images: number; searchable: boolean;
}

export type Role = 'user' | 'artisan' | 'admin' | 'researcher';

export interface User {
  id: number; email: string; display_name: string; initials: string; role: Role; favorites_count: number;
}

export interface AuthResponse { access: string; refresh: string; user: User }

export interface Dashboard {
  products: number; categories: number; artisans: number; images_total: number; images_indexed: number;
  jobs_pending: number; jobs_failed: number; indexing_success_rate: number | null; products_pending_review: number;
  recent_activity: { id: number; actor: string | null; action: string; summary: string; created_at: string }[];
}

export interface EvaluationMetrics {
  precision_at_5: number; recall_at_10: number; mrr: number; ndcg_at_10: number; top1_exact_accuracy: number;
  latency_mean_ms: number; latency_p95_ms: number; queries: number;
}

export interface EvaluationRun {
  id: number; model_name: string; model_version: string; dataset_version: string; backend: string;
  status: 'pending' | 'running' | 'completed' | 'failed'; query_count: number; metrics: EvaluationMetrics;
  breakdown: Record<string, EvaluationMetrics>; config: Record<string, unknown>; error_message: string;
  created_at: string; finished_at: string | null;
}

export interface FormOptions {
  categories: { id: number; name: string; slug: string }[];
  regions: string[];
  artisans: { id: number; name: string; city: string }[];
}

export interface AdminProduct extends ProductDetail { is_featured: boolean }

export interface ApiErrorBody { error: { code: string; message: string; details: Record<string, unknown> } }

export interface SearchHit { rank: number; product: Product; visual_similarity: number | null; matched_image_id: number | null }
