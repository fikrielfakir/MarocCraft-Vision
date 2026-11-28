import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BadgeCheck, ChevronRight, Hand, Heart, MapPin, Package, Sparkles } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import { ContactActions } from '@/components/ContactActions';
import { Screen } from '@/components/Screen';
import { Avatar, Body, Carousel, ErrorState, IconButton, Kicker, Loading, ProductCard, SectionTitle } from '@/components/ui';
import { canUseLab, useAuth } from '@/store/auth';
import { useFavoriteToggle } from '@/store/favorites';
import { useResponsive } from '@/theme/responsive';
import { colors, fonts, formatMAD, radius, shadows } from '@/theme/tokens';

export default function ProductScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const product = useQuery({ queryKey: ['product', id], queryFn: () => Api.product(id) });
  const similar = useQuery({ queryKey: ['similar', id], queryFn: () => Api.similar(id), enabled: !!product.data });
  const artisan = useQuery({
    queryKey: ['artisan', product.data?.artisan?.id], queryFn: () => Api.artisan(product.data!.artisan!.id),
    enabled: !!product.data?.artisan,
  });
  const fav = useFavoriteToggle();
  const [slide, setSlide] = useState(0);
  const r = useResponsive();
  const slideWidth = r.contentWidth;
  const cardW = r.wide ? 200 : Math.round(r.contentWidth * 0.46);

  const p = product.data;
  const isFav = p ? fav.isFavorite(p.id, p.is_favorite) : false;

  const expert = canUseLab(useAuth((s) => s.user));
  // Fallback so the gallery is never an empty box.
  const gallery = p ? (p.images.length ? p.images : p.image_url ? [{ id: 0, url: p.image_url }] : []) : [];

  return (
    <Screen title="Fiche produit"
      right={p ? <IconButton icon={Heart} label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'} active={isFav}
        onPress={() => fav.toggle(p.id, isFav)} /> : undefined}>
      {product.isLoading ? <Loading /> : product.isError || !p ? (
        <ErrorState message={errorMessage(product.error)} onRetry={product.refetch} />
      ) : (
        <>
          <View style={[styles.gallery, { height: Math.min(slideWidth, r.wide ? 460 : 420) }]}>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => setSlide(Math.round(e.nativeEvent.contentOffset.x / slideWidth))}
              onScroll={(e) => setSlide(Math.round(e.nativeEvent.contentOffset.x / slideWidth))} scrollEventThrottle={64}>
              {gallery.map((im) => (
                <Image key={im.id} source={{ uri: im.url }} style={{ width: slideWidth, height: '100%' }} contentFit="cover"
                  accessibilityLabel={p.name} transition={250} />
              ))}
            </ScrollView>
            {gallery.length > 1 ? (
              <View style={styles.dots}>
                {gallery.map((im, i) => <View key={im.id} style={[styles.dot, i === slide && styles.dotActive]} />)}
              </View>
            ) : null}
            <View style={styles.badge}><Sparkles size={13} color={colors.goldSoft} /><Text style={styles.badgeText}>Pièce artisanale</Text></View>
          </View>

          <View style={styles.infoCard}>
            <Kicker>{p.category.name}{p.region ? ` · ${p.region}` : ''}</Kicker>
            <Text style={[styles.name, { fontSize: r.fs(26), lineHeight: r.fs(31) }]}>{p.name}</Text>
            {p.brand || p.subcategory ? (
              <Text style={styles.brand}>{[p.brand, p.subcategory && `${p.subcategory.charAt(0).toUpperCase()}${p.subcategory.slice(1)}`].filter(Boolean).join(' · ')}</Text>
            ) : null}
            <View style={styles.priceRow}>
              <Text style={[styles.price, { fontSize: r.fs(26) }]}>{formatMAD(p.price_mad)}</Text>
              <View style={styles.stock}>
                <Package size={14} color={colors.green} />
                <Text style={styles.stockText}>{p.stock > 0 ? `${p.stock} en stock` : 'Sur commande'}</Text>
              </View>
            </View>
          </View>

          {p.artisan ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`Voir ${p.artisan.name}`} onPress={() => router.push(`/artisans/${p.artisan!.id}`)}
              style={({ pressed }) => [styles.artisan, pressed && { backgroundColor: colors.sandLight }]}>
              <Avatar name={p.artisan.name} initials={p.artisan.initials} url={p.artisan.photo_url} size={50} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Text numberOfLines={1} style={styles.artisanName}>{p.artisan.name}</Text>
                  {p.artisan.is_verified ? <BadgeCheck size={15} color={colors.green} /> : null}
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MapPin size={12} color={colors.muted} />
                  <Text numberOfLines={1} style={styles.small}>{p.artisan.craft} · {p.artisan.city}</Text>
                </View>
              </View>
              <ChevronRight size={20} color={colors.muted} />
            </Pressable>
          ) : null}

          <View style={{ gap: 10 }}>
            <SectionTitle title="Une création qui raconte une histoire" />
            <Body>{p.description}</Body>
            {p.materials ? (
              <View style={styles.material}>
                <Hand size={16} color={colors.goldDeep} />
                <Text style={styles.materialText}><Text style={{ fontWeight: '800' }}>Matériaux : </Text>{p.materials}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {p.tags.map((t) => <View key={t} style={styles.tag}><Text style={styles.tagText}>{t}</Text></View>)}
            </View>
          </View>

          {p.artisan ? (
            <ContactActions phone={artisan.data?.contact_phone} email={artisan.data?.contact_email} subject={p.name}
              onOpenProfile={() => router.push(`/artisans/${p.artisan!.id}`)} />
          ) : null}

          {similar.data?.results.length ? (
            <>
              <SectionTitle title="Visuellement similaires" subtitle={expert ? 'Calculé par MobileNetV2' : 'Des créations qui lui ressemblent'} />
              <Carousel gap={12}>
                {similar.data.results.map((s) => (
                  <ProductCard key={s.product.id} width={cardW} name={s.product.name} price={s.product.price_mad}
                    imageUrl={s.product.thumbnail_url ?? s.product.image_url} similarity={s.visual_similarity} subtitle={s.product.category.name}
                    onPress={() => router.push(`/products/${s.product.id}`)} />
                ))}
              </Carousel>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  gallery: { backgroundColor: colors.sand, borderRadius: radius.xl, overflow: 'hidden', ...shadows.md },
  dots: { position: 'absolute', bottom: 14, alignSelf: 'center', flexDirection: 'row', gap: 6, backgroundColor: colors.scrimSoft,
    paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.onDarkFaint },
  dotActive: { backgroundColor: colors.white, width: 18 },
  badge: { position: 'absolute', top: 14, left: 14, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.scrimBadge,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  badgeText: { fontFamily: fonts.sansBold, fontSize: 12, color: colors.white },
  infoCard: { gap: 6, marginTop: -2 },
  name: { fontFamily: fonts.serif, color: colors.text, letterSpacing: -0.3 },
  brand: { fontFamily: fonts.sansSemibold, fontSize: 14, color: colors.textSoft },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' },
  price: { fontFamily: fonts.sansExtrabold, color: colors.green, letterSpacing: -0.5 },
  stock: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.greenSoft, paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  stockText: { fontFamily: fonts.sansBold, fontSize: 12.5, color: colors.green },
  small: { fontFamily: fonts.sans, fontSize: 13, color: colors.muted, flexShrink: 1 },
  artisan: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderRadius: radius.card,
    borderWidth: 1, borderColor: colors.border, padding: 12, ...shadows.sm },
  artisanName: { fontFamily: fonts.sansExtrabold, fontSize: 15.5, color: colors.text, flexShrink: 1 },
  material: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.goldTintLight, borderRadius: radius.sm, padding: 12 },
  materialText: { fontFamily: fonts.sans, fontSize: 13.5, color: colors.textSoft, flex: 1 },
  tag: { minHeight: 34, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border, justifyContent: 'center' },
  tagText: { fontFamily: fonts.sansBold, fontSize: 13, color: colors.textSoft },
});
