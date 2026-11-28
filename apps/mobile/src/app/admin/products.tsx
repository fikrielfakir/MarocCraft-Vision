import { FlashList } from '@shopify/flash-list';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Plus, RefreshCw } from 'lucide-react-native';
import { Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import type { AdminProduct } from '@/api/types';
import { Screen } from '@/components/Screen';
import { ListRowSkeleton } from '@/components/Skeleton';
import { toast } from '@/components/Toast';
import { EmptyState, ErrorState, IconButton } from '@/components/ui';
import { useResponsive } from '@/theme/responsive';
import { colors, fonts, formatMAD, radius, shadows } from '@/theme/tokens';

const STATUS: Record<string, { label: string; color: string; bg: string }> = {
  published: { label: 'Publié', color: colors.green, bg: colors.greenSoft },
  draft: { label: 'Brouillon', color: colors.textSoft, bg: colors.sand },
  pending: { label: 'En attente', color: colors.goldDeep, bg: colors.goldTint },
  archived: { label: 'Archivé', color: colors.muted, bg: colors.sand },
};

export default function AdminProducts() {
  const router = useRouter();
  const qc = useQueryClient();
  const r = useResponsive();
  const products = useQuery({ queryKey: ['admin-products'], queryFn: Api.adminProducts });
  const reindex = useMutation({
    mutationFn: Api.reindexProduct,
    onSuccess: () => { toast('Réindexation lancée', 'success'); qc.invalidateQueries({ queryKey: ['admin-products'] }); },
    onError: (e) => toast(errorMessage(e), 'error'),
  });

  const renderRow = ({ item: p }: { item: AdminProduct }) => {
    const indexed = p.images.filter((i) => i.index_status === 'indexed').length;
    const failed = p.images.some((i) => i.index_status === 'failed');
    const status = STATUS[p.status] ?? STATUS.draft;
    const busy = reindex.isPending && reindex.variables === p.id;
    return (
      <View style={styles.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={p.name} onPress={() => router.push(`/products/${p.id}`)}
          style={styles.rowMain}>
          <View style={styles.thumb}>{p.image_url ? <Image source={{ uri: p.thumbnail_url ?? p.image_url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}</View>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
            <Text style={styles.small} numberOfLines={1}>{p.category.name} · {formatMAD(p.price_mad)}</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <View style={[styles.badge, { backgroundColor: status.bg }]}><Text style={[styles.badgeText, { color: status.color }]}>{status.label}</Text></View>
              <View style={[styles.badge, { backgroundColor: failed ? colors.dangerSoft : colors.greenMist }]}>
                <Text style={[styles.badgeText, { color: failed ? colors.danger : indexed === p.images.length && indexed ? colors.green : colors.terracotta }]}>
                  {p.images.length ? `${indexed}/${p.images.length} indexée${p.images.length > 1 ? 's' : ''}` : 'Aucune image'}
                </Text>
              </View>
            </View>
          </View>
        </Pressable>
        <IconButton icon={RefreshCw} label={`Réindexer ${p.name}`} onPress={() => reindex.mutate(p.id)}
          style={busy ? { opacity: 0.4 } : undefined} />
      </View>
    );
  };

  return (
    <Screen scroll={false} title="Produits" subtitle="Publication et indexation pour la recherche visuelle."
      right={<IconButton icon={Plus} label="Nouveau produit" variant="solid" onPress={() => router.push('/admin/new-product')} />}>
      <FlashList
        data={products.data?.results ?? []}
        keyExtractor={(p) => String(p.id)}
        renderItem={renderRow}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={{ paddingHorizontal: r.gutter, paddingTop: 12, paddingBottom: 32 }}
        ListEmptyComponent={products.isLoading ? <ListRowSkeleton /> : products.isError ? (
          <ErrorState message={errorMessage(products.error)} onRetry={products.refetch} />
        ) : <EmptyState vector="upload_product" title="Aucun produit" action="Ajouter un produit" onAction={() => router.push('/admin/new-product')} />}
        refreshControl={<RefreshControl refreshing={products.isRefetching} onRefresh={() => { products.refetch(); }} tintColor={colors.green} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.white, borderRadius: radius.card,
    borderWidth: 1, borderColor: colors.border, padding: 10, ...shadows.sm },
  rowMain: { flexDirection: 'row', flex: 1, gap: 12, alignItems: 'center' },
  thumb: { width: 64, height: 64, borderRadius: 14, backgroundColor: colors.sand, overflow: 'hidden' },
  name: { fontFamily: fonts.sansBold, fontSize: 15, color: colors.text },
  small: { fontFamily: fonts.sans, fontSize: 12.5, color: colors.muted },
  badge: { borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  badgeText: { fontFamily: fonts.sansBold, fontSize: 11 },
});
