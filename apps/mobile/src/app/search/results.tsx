import { Image } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { Camera, Pencil, SlidersHorizontal } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { CategoryIcon } from '@/components/Art';
import { FilterSheet } from '@/components/FilterSheet';
import { Screen } from '@/components/Screen';
import { Body, Button, Chip, ChipRow, EmptyState, Grid, IconButton, ProductCard } from '@/components/ui';
import { useFavoriteToggle } from '@/store/favorites';
import { useSearch } from '@/store/search';
import { colors, fonts, radius } from '@/theme/tokens';

export default function Results() {
  const router = useRouter();
  const { image, result, filters, setFilters, patch } = useSearch();
  const [sheet, setSheet] = useState(false);
  const [category, setCategory] = useState<string | null>(null);
  const fav = useFavoriteToggle();

  if (!image || !result) return <Redirect href="/scanner" />;

  const rerun = (next: typeof filters) => {
    setFilters(next);
    setSheet(false);
    patch({ status: 'selected', result: null });
    router.replace('/search/processing');
  };

  const categories = Array.from(new Map(result.results.map((r) => [r.product.category.slug, r.product.category])).values());
  const shown = result.results.filter((r) => !category || r.product.category.slug === category);
  const activeFilters = Object.values(filters).filter(Boolean).length;
  const predicted = result.analysis.predicted_category;

  if (result.results.length === 0) {
    return (
      <Screen title="Résultats de recherche">
        <EmptyState image={require('../../../assets/illustrations/empty_search.png')} title="Aucune création similaire trouvée."
          text="Essayez une autre photo, améliorez le cadrage ou modifiez vos critères." />
        <Button label="Essayer une autre photo" icon={Camera} onPress={() => router.replace('/scanner')} />
        {activeFilters ? <Button label="Retirer les filtres" variant="secondary" onPress={() => rerun({})} /> : null}
        <View style={styles.tips}>
          <Text style={styles.tipsTitle}>Quelques conseils</Text>
          {['Photographiez un seul objet.', 'Choisissez un arrière-plan simple.', 'Utilisez une photo bien éclairée.'].map((t) => (
            <Body key={t} muted style={{ fontSize: 14 }}>✓ {t}</Body>
          ))}
        </View>
      </Screen>
    );
  }

  return (
    <Screen title="Résultats de recherche"
      right={<IconButton icon={SlidersHorizontal} label="Filtres" onPress={() => setSheet(true)} />}
      overlay={<FilterSheet visible={sheet} value={filters} onClose={() => setSheet(false)} onApply={rerun} />}>
      <View style={styles.query}>
        <Image source={{ uri: image.uri }} style={styles.queryImage} contentFit="contain" />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.kicker}>VOTRE RECHERCHE</Text>
          <Text style={styles.queryTitle}>{predicted ? predicted.name : 'Recherche par image'}</Text>
          <Text style={styles.small}>Recherche par image · {result.model.name} · {result.search.duration_ms} ms</Text>
        </View>
        <IconButton icon={Pencil} label="Changer de photo" onPress={() => router.replace('/scanner')}
          style={{ backgroundColor: 'transparent', borderColor: 'transparent' }} />
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.count}>{result.results.length} création{result.results.length > 1 ? 's' : ''} similaire{result.results.length > 1 ? 's' : ''}</Text>
          <Text style={styles.small}>Classées par ressemblance visuelle</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => setSheet(true)} style={styles.filterButton}>
          <SlidersHorizontal size={16} color={colors.text} />
          <Text style={styles.filterText}>Filtres{activeFilters ? ` (${activeFilters})` : ''}</Text>
        </Pressable>
      </View>

      <ChipRow>
        <Chip label="Tout" active={!category} count={result.results.length} onPress={() => setCategory(null)} />
        {categories.map((c) => (
          <Chip key={c.slug} label={c.name} active={category === c.slug} leading={<CategoryIcon icon={c.icon} size={20} />}
            count={result.results.filter((r) => r.product.category.slug === c.slug).length} onPress={() => setCategory(c.slug)} />
        ))}
      </ChipRow>

      <Grid data={shown} keyExtractor={(r) => r.product.id} renderItem={(r) => (
        <ProductCard name={r.product.name} price={r.product.price_mad} imageUrl={r.product.image_url} rank={r.rank}
          subtitle={r.product.category.name} similarity={r.visual_similarity} onPress={() => router.push(`/products/${r.product.id}`)}
          favorite={fav.isFavorite(r.product.id, r.product.is_favorite)}
          onToggleFavorite={() => fav.toggle(r.product.id, fav.isFavorite(r.product.id, r.product.is_favorite))} />
      )} />
      <Body muted style={{ fontSize: 12, textAlign: 'center' }}>
        Le score mesure la ressemblance visuelle entre images ; ce n’est pas une probabilité que les objets soient identiques.
      </Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  query: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.sandLight, borderRadius: radius.card,
    borderWidth: 1, borderColor: colors.border, padding: 12 },
  queryImage: { width: 72, height: 72, borderRadius: 12, backgroundColor: colors.sand },
  kicker: { fontFamily: fonts.sans, fontSize: 11, letterSpacing: 1, color: colors.muted },
  queryTitle: { fontFamily: fonts.sansExtrabold, fontSize: 17, color: colors.text },
  small: { fontFamily: fonts.sans, fontSize: 12, color: colors.muted },
  count: { fontFamily: fonts.sansExtrabold, fontSize: 19, color: colors.text },
  filterButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.white },
  filterText: { fontFamily: fonts.sansBold, fontSize: 14, color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { width: '50%', padding: 6 },
  emptyTitle: { fontFamily: fonts.serif, fontSize: 28, color: colors.text, textAlign: 'center' },
  tips: { backgroundColor: colors.sand, borderRadius: radius.card, padding: 18, gap: 6 },
  tipsTitle: { fontFamily: fonts.sansExtrabold, fontSize: 16, color: colors.text },
});
