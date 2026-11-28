import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import { Screen } from '@/components/Screen';
import { ProductGridSkeleton } from '@/components/Skeleton';
import { Body, Button, EmptyState, ErrorState, Grid, ProductCard } from '@/components/ui';
import { useAuth } from '@/store/auth';
import { useFavoriteToggle, useGuestFavorites } from '@/store/favorites';
import { colors, fonts, radius } from '@/theme/tokens';

export default function Favorites() {
  const router = useRouter();
  const user = useAuth((s) => s.user);
  const guestIds = useGuestFavorites((s) => s.ids);
  const fav = useFavoriteToggle();
  const favorites = useQuery({
    queryKey: ['favorites', user?.id ?? 'guest', user ? null : guestIds],
    queryFn: async () => (user
      ? (await Api.favorites()).results
      : guestIds.length ? (await Api.products({ ids: guestIds.join(','), page_size: 100 })).results : []),
    placeholderData: keepPreviousData,
  });
  // Hide items un-hearted a moment ago (optimistic) before the refetch lands.
  const items = (favorites.data ?? []).filter((p) => fav.isFavorite(p.id, true));

  return (
    <Screen variant="large" title="Mes inspirations" subtitle="Toutes vos découvertes préférées.">
      {!user ? (
        <View style={styles.note}>
          <Body muted style={{ fontSize: 14 }}>Vos favoris sont enregistrés sur cet appareil. Connectez-vous pour les retrouver partout.</Body>
          <Button label="Se connecter" variant="secondary" onPress={() => router.push('/login')} />
        </View>
      ) : null}
      {favorites.isLoading ? <ProductGridSkeleton count={4} /> : favorites.isError ? (
        <ErrorState message={errorMessage(favorites.error)} onRetry={favorites.refetch} />
      ) : items.length === 0 ? (
        <EmptyState vector="no_favorites" title="Aucun favori pour l’instant" text="Touchez le cœur d’une création pour l’ajouter à votre collection."
          action="Explorer les créations" onAction={() => router.navigate('/explore')} />
      ) : (
        <>
          <Text style={styles.count}>Créations ({items.length})</Text>
          <Grid data={items} keyExtractor={(p) => p.id} renderItem={(p) => (
            <ProductCard name={p.name} price={p.price_mad} imageUrl={p.thumbnail_url ?? p.image_url} subtitle={p.category.name}
              onPress={() => router.push(`/products/${p.id}`)} favorite onToggleFavorite={() => fav.toggle(p.id, true)} />
          )} />
          <View style={styles.collection}>
            <Text style={styles.collectionTitle}>Votre collection d’inspirations</Text>
            <Body muted style={{ fontSize: 14 }}>Enregistrez les créations que vous aimez pour les retrouver à tout moment.</Body>
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { backgroundColor: colors.sand, borderRadius: radius.card, padding: 16, gap: 12 },
  emptyTitle: { fontFamily: fonts.serif, fontSize: 22, color: colors.text },
  count: { fontFamily: fonts.sansBold, fontSize: 16, color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  cell: { width: '50%', padding: 6 },
  collection: { backgroundColor: colors.greenSoft, borderRadius: radius.card, padding: 18, gap: 6 },
  collectionTitle: { fontFamily: fonts.sansExtrabold, fontSize: 18, color: colors.greenDark },
});
