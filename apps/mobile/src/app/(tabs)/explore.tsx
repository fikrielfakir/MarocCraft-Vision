import { FlashList } from '@shopify/flash-list';
import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowUpDown, ScanSearch, Search, SlidersHorizontal } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import type { SearchFilters } from '@/api/types';
import { CategoryIcon } from '@/components/Art';
import { FilterSheet } from '@/components/FilterSheet';
import { Screen } from '@/components/Screen';
import { OptionSheet } from '@/components/Sheet';
import { ProductGridSkeleton } from '@/components/Skeleton';
import { Chip, ChipRow, EmptyState, ErrorState, IconButton, ProductCard } from '@/components/ui';
import { useFavoriteToggle } from '@/store/favorites';
import { useResponsive } from '@/theme/responsive';
import { colors, fonts, radius, shadows } from '@/theme/tokens';

type Ordering = 'recent' | 'price_mad' | '-price_mad' | 'name';
const ORDERINGS: { value: Ordering; label: string }[] = [
  { value: 'recent', label: 'Plus récents' },
  { value: 'price_mad', label: 'Prix croissant' },
  { value: '-price_mad', label: 'Prix décroissant' },
  { value: 'name', label: 'Nom (A → Z)' },
];
const PAGE_SIZE = 12;

export default function Explore() {
  const router = useRouter();
  const params = useLocalSearchParams<{ category?: string; q?: string }>();
  const r = useResponsive();
  const [query, setQuery] = useState(params.q ?? '');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState<SearchFilters>({ category: params.category });
  const [ordering, setOrdering] = useState<Ordering>('recent');
  const [filterSheet, setFilterSheet] = useState(false);
  const [sortSheet, setSortSheet] = useState(false);
  const fav = useFavoriteToggle();

  // A category chosen from Home arrives as a route param: adopt it when it changes (derived state, no effect).
  const [lastParam, setLastParam] = useState(params.category);
  if (params.category !== lastParam) {
    setLastParam(params.category);
    setFilters((f) => ({ ...f, category: params.category }));
  }
  // A text search started from Home or the scanner's "Texte" mode arrives as ?q=.
  const [lastQ, setLastQ] = useState(params.q);
  if (params.q !== lastQ) {
    setLastQ(params.q);
    setQuery(params.q ?? '');
  }
  useEffect(() => { const t = setTimeout(() => setDebounced(query.trim()), 300); return () => clearTimeout(t); }, [query]);

  const categories = useQuery({ queryKey: ['categories'], queryFn: Api.categories });
  const products = useInfiniteQuery({
    queryKey: ['products', debounced, filters, ordering],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => Api.products({
      page: pageParam, page_size: PAGE_SIZE, search: debounced || undefined,
      ordering: ordering === 'recent' ? undefined : ordering,
      category: filters.category, price_max: filters.price_max, region: filters.region,
      subcategory: filters.subcategory, brand: filters.brand, in_stock: filters.in_stock,
    }),
    getNextPageParam: (last, pages) => (last.next ? pages.length + 1 : undefined),
    placeholderData: keepPreviousData, // keep the grid visible while typing / filtering
  });

  const items = products.data?.pages.flatMap((p) => p.results) ?? [];
  const total = products.data?.pages[0]?.count ?? 0;
  const singleCategory = filters.category && !filters.category.includes(',') ? filters.category : undefined;
  const activeFilters = [filters.price_max, filters.region, filters.subcategory, filters.brand, filters.in_stock].filter(Boolean).length;
  const half = r.gap / 2;

  const header = (
    <View style={{ gap: 16, paddingHorizontal: half, paddingBottom: 12 }}>
      <View style={styles.search}>
        <Search size={19} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Rechercher une création…" placeholderTextColor={colors.muted}
          style={styles.input} accessibilityLabel="Rechercher une création" returnKeyType="search" />
        {products.isFetching && !products.isFetchingNextPage && products.data ? <ActivityIndicator size="small" color={colors.green} /> : null}
        <Pressable accessibilityRole="button" accessibilityLabel="Recherche par photo" onPress={() => router.navigate('/scanner')}
          hitSlop={12} style={styles.camera}>
          <ScanSearch size={18} color={colors.white} />
        </Pressable>
      </View>
      <ChipRow>
        <Chip label="Tout" active={!filters.category} onPress={() => setFilters({ ...filters, category: undefined })} />
        {(categories.data ?? []).map((c) => (
          <Chip key={c.id} label={c.name} active={singleCategory === c.slug} leading={<CategoryIcon icon={c.icon} size={20} />}
            onPress={() => setFilters({ ...filters, category: c.slug })} />
        ))}
      </ChipRow>
      <View style={styles.toolbar}>
        <Text numberOfLines={1} style={styles.count}>{total} création{total > 1 ? 's' : ''}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Trier" onPress={() => setSortSheet(true)} style={styles.tool}>
          <ArrowUpDown size={15} color={colors.text} />
          <Text numberOfLines={1} style={styles.toolText}>{ORDERINGS.find((o) => o.value === ordering)!.label}</Text>
        </Pressable>
      </View>
    </View>
  );

  return (
    <Screen tab scroll={false} variant="large" back={false} title="Explorer"
      right={<IconButton icon={SlidersHorizontal} label={`Filtres${activeFilters ? ` (${activeFilters} actifs)` : ''}`}
        active={activeFilters > 0} onPress={() => setFilterSheet(true)} />}
      overlay={(
        <>
          <FilterSheet visible={filterSheet} value={filters} onClose={() => setFilterSheet(false)}
            onApply={(f) => { setFilters(f); setFilterSheet(false); }} />
          <OptionSheet visible={sortSheet} title="Trier par" options={ORDERINGS} value={ordering}
            onSelect={setOrdering} onClose={() => setSortSheet(false)} />
        </>
      )}>
      <FlashList
        data={products.isError || products.isLoading ? [] : items}
        key={r.columns}
        numColumns={r.columns}
        keyExtractor={(p) => String(p.id)}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: r.gutter - half, paddingTop: 12, paddingBottom: 24 }}
        ListHeaderComponent={header}
        renderItem={({ item: p }) => (
          <View style={{ padding: half }}>
            <ProductCard name={p.name} price={p.price_mad} imageUrl={p.thumbnail_url ?? p.image_url} subtitle={p.brand || p.category.name}
              onPress={() => router.push(`/products/${p.id}`)}
              favorite={fav.isFavorite(p.id, p.is_favorite)} onToggleFavorite={() => fav.toggle(p.id, fav.isFavorite(p.id, p.is_favorite))} />
          </View>
        )}
        ListEmptyComponent={(
          <View style={{ paddingHorizontal: half }}>
            {products.isLoading ? <ProductGridSkeleton /> : products.isError ? (
              <ErrorState message={errorMessage(products.error)} onRetry={products.refetch} />
            ) : (
              <EmptyState vector="no_results" title="Aucun résultat" text="Aucune création ne correspond à ces critères."
                action="Réinitialiser" onAction={() => { setFilters({}); setQuery(''); }} />
            )}
          </View>
        )}
        ListFooterComponent={products.isFetchingNextPage ? <ActivityIndicator style={{ margin: 20 }} color={colors.green} /> : null}
        onEndReachedThreshold={0.4}
        onEndReached={() => { if (products.hasNextPage && !products.isFetchingNextPage) products.fetchNextPage(); }}
        refreshControl={<RefreshControl refreshing={products.isRefetching && !products.isFetchingNextPage}
          onRefresh={() => { products.refetch(); }} tintColor={colors.green} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, backgroundColor: colors.white, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border, paddingLeft: 18, paddingRight: 6, ...shadows.sm },
  input: { flex: 1, fontFamily: fonts.sans, fontSize: 15, color: colors.text, minHeight: 44 },
  camera: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  count: { flex: 1, fontFamily: fonts.serif, fontSize: 19, color: colors.text },
  tool: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  toolText: { fontFamily: fonts.sansBold, fontSize: 13, color: colors.text },
});
