import { useMutation, useQuery } from '@tanstack/react-query';
import { isCancel } from 'axios';
import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { ArrowLeft, Camera, Search, SlidersHorizontal, Sparkles } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated, LayoutChangeEvent, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  useWindowDimensions, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/api/client';
import { Api, PickedImage } from '@/api/endpoints';
import type { SearchFilters, SearchHit, VisualSearchResponse } from '@/api/types';
import { CategoryIcon } from '@/components/Art';
import { FilterSheet } from '@/components/FilterSheet';
import { cropImage, imageSize, Rect } from '@/components/imageTools';
import { DEFAULT_MARGIN, SelectionBox } from '@/components/SelectionBox';
import { ProductGridSkeleton } from '@/components/Skeleton';
import { Body, Chip, ChipRow, EmptyState, ErrorState, Grid, ProductCard } from '@/components/ui';
import { canUseLab, useAuth } from '@/store/auth';
import { useFavoriteToggle } from '@/store/favorites';
import { useSearch } from '@/store/search';
import { useResponsive } from '@/theme/responsive';
import { colors, fonts, radius, shadows } from '@/theme/tokens';

type Run = { region: Rect | null; q: string; filters: SearchFilters; model?: string };
const nativeDriver = Platform.OS !== 'web';

/**
 * Google-Lens-style results: the photo stays on screen with an adjustable selection box; results
 * live in a draggable sheet. Moving the box re-runs the search on that region; words typed in the
 * sheet refine the visual search (combined search, cahier EF-M11 / EF-M19).
 */
export default function LensScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const r = useResponsive();
  const image = useSearch((s) => s.image);
  const model = useSearch((s) => s.model);
  const setModel = useSearch((s) => s.setModel);
  const expert = canUseLab(useAuth((s) => s.user));
  const fav = useFavoriteToggle();

  const [frame, setFrame] = useState<{ width: number; height: number } | null>(null);
  const [natural, setNatural] = useState<{ width: number; height: number } | null>(null);
  const [region, setRegion] = useState<Rect | null>(null);
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<SearchFilters>({});
  const [category, setCategory] = useState<string | null>(null);
  const [filterSheet, setFilterSheet] = useState(false);
  const [progress, setProgress] = useState(0);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const controller = useRef<AbortController | null>(null);
  const boundsRef = useRef<Rect | null>(null);

  const models = useQuery({ queryKey: ['models'], queryFn: Api.models, enabled: expert });

  // ---------------------------------------------------------------- search
  const search = useMutation({
    mutationFn: async (run: Run): Promise<VisualSearchResponse> => {
      controller.current?.abort();
      controller.current = new AbortController();
      setProgress(0);
      const b = boundsRef.current;
      const size = natural ?? await imageSize(image!);
      // No region yet = the default box (central 70 %), so what is searched always matches what is framed.
      const rect = run.region && b
        ? { x: (run.region.x - b.x) * (size.width / b.width), y: (run.region.y - b.y) * (size.width / b.width),
          width: run.region.width * (size.width / b.width), height: run.region.height * (size.width / b.width) }
        : { x: size.width * DEFAULT_MARGIN, y: size.height * DEFAULT_MARGIN,
          width: size.width * (1 - 2 * DEFAULT_MARGIN), height: size.height * (1 - 2 * DEFAULT_MARGIN) };
      const upload: PickedImage = await cropImage(image!, rect);
      return Api.visualSearch(upload, {
        q: run.q, filters: run.filters, model: run.model, signal: controller.current.signal, onUpload: setProgress,
      });
    },
  });
  const { mutate } = search;
  const runSearch = useCallback((patch: Partial<Run> = {}) => {
    setCategory(null);
    mutate({ region, q, filters, model, ...patch });
  }, [mutate, region, q, filters, model]);

  useEffect(() => {
    if (image) mutate({ region: null, q: '', filters: {}, model });
    return () => controller.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- first search on arrival only
  }, [image]);

  useEffect(() => {
    if (!image) return;
    let alive = true;
    imageSize(image).then((size) => { if (alive) setNatural(size); }).catch(() => undefined);
    return () => { alive = false; };
  }, [image]);

  // ---------------------------------------------------------------- photo area layout
  const collapsedTop = Math.round(H * 0.54);
  const expandedTop = insets.top + 64;
  const onPhotoLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setFrame({ width, height });
  };
  // Displayed image rectangle (contentFit="contain") inside the photo area.
  const bounds = useMemo<Rect | null>(() => {
    if (!frame || !natural) return null;
    const scale = Math.min(frame.width / natural.width, frame.height / natural.height);
    const w = natural.width * scale;
    const h = natural.height * scale;
    return { x: (frame.width - w) / 2, y: (frame.height - h) / 2, width: w, height: h };
  }, [frame, natural]);
  useEffect(() => { boundsRef.current = bounds; }, [bounds]);

  // ---------------------------------------------------------------- draggable sheet
  const maxShift = collapsedTop - expandedTop;
  const [shift] = useState(() => new Animated.Value(Math.max(0, maxShift)));
  const shiftValue = useRef(maxShift);
  useEffect(() => {
    const id = shift.addListener(({ value }) => { shiftValue.current = value; });
    return () => shift.removeListener(id);
  }, [shift]);
  const snap = useCallback((to: number) => {
    Animated.spring(shift, { toValue: to, useNativeDriver: nativeDriver, bounciness: 4 }).start();
  }, [shift]);
  // PanResponder handlers read refs only inside gesture callbacks, never during render (rule false positive).
  // eslint-disable-next-line react-hooks/refs
  const [pan] = useState(() => {
    let startShift = 0;
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 6,
      onPanResponderGrant: () => { startShift = shiftValue.current; },
      onPanResponderMove: (_e, g) => shift.setValue(Math.min(Math.max(startShift + g.dy, 0), maxShift)),
      onPanResponderRelease: (_e, g) => {
        const goUp = g.vy < -0.3 || (Math.abs(g.vy) <= 0.3 && shiftValue.current < maxShift / 2);
        Animated.spring(shift, { toValue: goUp ? 0 : maxShift, useNativeDriver: nativeDriver, bounciness: 4 }).start();
      },
    });
  });

  if (!image) return <Redirect href="/scanner" />;

  const data = search.data;
  const results = data?.results ?? [];
  const nearest = data?.nearest ?? [];
  const categories = Array.from(new Map(results.map((x) => [x.product.category.slug, x.product.category])).values());
  const shown = results.filter((x) => !category || x.product.category.slug === category);
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const predicted = data?.analysis?.predicted_category;
  const searchableModels = (models.data ?? []).filter((m) => m.searchable);

  const renderHit = (x: SearchHit) => (
    <ProductCard name={x.product.name} price={x.product.price_mad}
      imageUrl={x.product.thumbnail_url ?? x.product.image_url} rank={x.rank || undefined} subtitle={x.product.brand || x.product.category.name}
      similarity={x.visual_similarity ?? undefined} onPress={() => router.push(`/products/${x.product.id}`)}
      favorite={fav.isFavorite(x.product.id, x.product.is_favorite)}
      onToggleFavorite={() => fav.toggle(x.product.id, fav.isFavorite(x.product.id, x.product.is_favorite))} />
  );

  return (
    <View style={styles.root}>
      {/* Photo + selection */}
      <View style={[styles.photo, { height: collapsedTop }]} onLayout={onPhotoLayout}>
        <Image source={{ uri: image.uri }} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel="Votre photo" />
        {bounds ? (
          <SelectionBox bounds={bounds} onChange={(box) => { setRegion(box); runSearch({ region: box }); }} />
        ) : null}
      </View>

      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Retour" onPress={() => (router.canGoBack() ? router.back() : router.replace('/scanner'))}
          style={styles.round}><ArrowLeft size={22} color={colors.white} /></Pressable>
        <Text style={styles.topHint}>Ajustez le cadre autour de l’objet</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Nouvelle photo" onPress={() => router.replace('/scanner')}
          style={styles.round}><Camera size={20} color={colors.white} /></Pressable>
      </View>

      {/* Results sheet */}
      <Animated.View style={[styles.sheet, { top: expandedTop, height: H - expandedTop, transform: [{ translateY: shift }] }]}>
        <View {...pan.panHandlers} style={styles.sheetHeader}>
          <Pressable accessibilityRole="button" accessibilityLabel="Agrandir ou réduire les résultats"
            onPress={() => snap(shiftValue.current > maxShift / 2 ? 0 : maxShift)} style={styles.grabber} hitSlop={12}>
            <View style={styles.grabberBar} />
          </Pressable>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>
                {search.isPending ? 'Analyse en cours…' : !data ? 'Résultats' : results.length ? `${results.length} création${results.length > 1 ? 's' : ''} similaire${results.length > 1 ? 's' : ''}` : nearest.length ? 'Pas de correspondance exacte' : 'Aucune correspondance'}
              </Text>
              <Text style={styles.sheetSub}>
                {search.isPending ? (progress < 1 ? `Envoi de la photo · ${Math.round(progress * 100)} %` : 'Comparaison avec le catalogue')
                  : predicted ? `Ressemble à : ${predicted.name}` : data && !results.length && nearest.length ? 'Voici les créations les plus proches du catalogue' : 'Classées par ressemblance visuelle'}
                {expert && data?.model && !search.isPending ? ` · ${data.model.name} · ${data.search.duration_ms} ms` : ''}
              </Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Filtres${activeFilters ? ` (${activeFilters})` : ''}`}
              onPress={() => setFilterSheet(true)} style={[styles.filterBtn, activeFilters > 0 && styles.filterBtnOn]}>
              <SlidersHorizontal size={18} color={activeFilters ? colors.white : colors.text} />
            </Pressable>
          </View>
          {search.isPending ? <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.max(8, progress * 100)}%` }]} /></View> : null}
        </View>

        <ScrollView contentContainerStyle={[styles.sheetBody, { paddingHorizontal: r.gutter, paddingBottom: insets.bottom + 32 }]}
          keyboardShouldPersistTaps="handled">
          {/* Text refinement = combined search */}
          <View style={styles.refine}>
            <Sparkles size={18} color={colors.goldDeep} />
            <TextInput ref={inputRef} value={q} onChangeText={setQ} placeholder="Affiner avec un mot : bleu, cuir, laiton…"
              placeholderTextColor={colors.muted} style={styles.refineInput} returnKeyType="search"
              onSubmitEditing={() => runSearch()} accessibilityLabel="Affiner la recherche avec du texte" />
            <Pressable accessibilityRole="button" accessibilityLabel="Lancer la recherche" onPress={() => runSearch()} style={styles.refineGo}>
              <Search size={18} color={colors.white} />
            </Pressable>
          </View>

          {expert && searchableModels.length > 1 ? (
            <ChipRow>
              {searchableModels.map((m) => (
                <Chip key={m.version} label={m.name} active={(model ?? 'mobilenet_v2_v1') === m.version}
                  onPress={() => { setModel(m.version); runSearch({ model: m.version }); }} />
              ))}
            </ChipRow>
          ) : null}

          {categories.length > 1 ? (
            <ChipRow>
              <Chip label="Tout" active={!category} count={results.length} onPress={() => setCategory(null)} />
              {categories.map((c) => (
                <Chip key={c.slug} label={c.name} active={category === c.slug} leading={<CategoryIcon icon={c.icon} size={20} />}
                  count={results.filter((x) => x.product.category.slug === c.slug).length} onPress={() => setCategory(c.slug)} />
              ))}
            </ChipRow>
          ) : null}

          {search.isPending ? <ProductGridSkeleton count={4} />
            : search.isError && !isCancel(search.error) ? (
              <ErrorState message={errorMessage(search.error)} onRetry={() => runSearch()} />
            ) : data?.reason === 'empty_catalog' ? (
              <EmptyState vector="ai_processing" title="Catalogue en préparation"
                text="Les créations ne sont pas encore indexées pour la recherche visuelle. Réessayez dans quelques instants." />
            ) : data && results.length === 0 && nearest.length > 0 ? (
              <View style={{ gap: 14 }}>
                <View style={styles.nearestNote}>
                  <Body size={13.5}>
                    Aucune création du catalogue ne ressemble assez à cet objet. Les plus proches sont affichées ci-dessous ;
                    recadrez l’objet ou affinez avec un mot pour de meilleurs résultats.
                  </Body>
                </View>
                <Grid data={nearest} keyExtractor={(x) => x.product.id} renderItem={(x) => renderHit({ ...x, rank: 0 })} />
              </View>
            ) : data && results.length === 0 ? (
              <View style={{ gap: 12 }}>
                <EmptyState vector="no_results" title="Aucune création similaire"
                  text={q ? 'Aucun résultat avec ce mot. Essayez un autre terme ou retirez-le.' : 'Ajustez le cadre autour de l’objet, essayez une autre photo ou décrivez-le avec des mots.'}
                  action="Chercher par texte" onAction={() => { snap(0); inputRef.current?.focus(); }} />
                <View style={styles.tips}>
                  {['Un seul objet, en entier.', 'Arrière-plan simple.', 'Bonne lumière.'].map((t) => <Body key={t} muted size={13.5}>✓ {t}</Body>)}
                </View>
              </View>
            ) : (
              <>
                <Grid data={shown} keyExtractor={(x) => x.product.id} renderItem={renderHit} />
                {results.length ? (
                  <Body muted size={12} style={{ textAlign: 'center' }}>
                    Le pourcentage mesure la ressemblance visuelle entre les images ; ce n’est pas la probabilité que les objets soient identiques.
                  </Body>
                ) : null}
              </>
            )}
        </ScrollView>
      </Animated.View>

      <FilterSheet visible={filterSheet} value={filters} onClose={() => setFilterSheet(false)}
        onApply={(f) => { setFilters(f); setFilterSheet(false); runSearch({ filters: f }); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0F0E' },
  nearestNote: { backgroundColor: colors.goldTint, borderRadius: 14, padding: 14 },
  photo: { width: '100%', backgroundColor: '#0B0F0E' },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 14 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  topHint: { fontFamily: fonts.sansSemibold, fontSize: 13, color: colors.white, backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, overflow: 'hidden' },
  sheet: { position: 'absolute', left: 0, right: 0, backgroundColor: colors.ivory, borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet, ...shadows.lg },
  sheetHeader: { paddingHorizontal: 20, paddingBottom: 10, borderBottomWidth: 1, borderColor: colors.border },
  grabber: { alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 40 },
  grabberBar: { width: 44, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetTitle: { fontFamily: fonts.serif, fontSize: 21, color: colors.text },
  sheetSub: { fontFamily: fonts.sans, fontSize: 13, color: colors.muted, marginTop: 2 },
  filterBtn: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white,
    alignItems: 'center', justifyContent: 'center' },
  filterBtnOn: { backgroundColor: colors.green, borderColor: colors.green },
  bar: { height: 4, borderRadius: 2, backgroundColor: colors.greenSoft, overflow: 'hidden', marginTop: 10 },
  barFill: { height: 4, backgroundColor: colors.green },
  sheetBody: { paddingTop: 14, gap: 16, width: '100%', maxWidth: 760, alignSelf: 'center' },
  refine: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border, paddingLeft: 16, paddingRight: 5, minHeight: 52, ...shadows.sm },
  refineInput: { flex: 1, fontFamily: fonts.sans, fontSize: 15, color: colors.text, minHeight: 44 },
  refineGo: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  tips: { backgroundColor: colors.sandLight, borderRadius: radius.card, padding: 14, gap: 4 },
});
