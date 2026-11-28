import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ArrowRight, BadgeCheck, Camera, Heart, ImageIcon, MapPin, ScanSearch, Search, Star } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import { Ornament, Vector, ZelligePattern } from '@/components/Art';
import { Screen } from '@/components/Screen';
import { ProductGridSkeleton } from '@/components/Skeleton';
import { Avatar, Carousel, ErrorState, Grid, IconButton, ImageTile, Kicker, ProductCard, SectionTitle } from '@/components/ui';
import { pickImage } from '@/components/usePickImage';
import { useFavoriteToggle } from '@/store/favorites';
import { useSearch } from '@/store/search';
import { useAuth } from '@/store/auth';
import { useResponsive } from '@/theme/responsive';
import { colors, fonts, radius, shadows } from '@/theme/tokens';

export default function Home() {
  const router = useRouter();
  const r = useResponsive();
  const home = useQuery({ queryKey: ['home'], queryFn: Api.home });
  // Random picks balanced across >= 4 categories; every refresh gives a new selection (cahier EF-M02 / EF-M03).
  const discover = useQuery({ queryKey: ['random'], queryFn: () => Api.random(r.columns * 3) });
  const select = useSearch((s) => s.select);
  const fav = useFavoriteToggle();
  const [text, setText] = useState('');
  const refresh = () => { home.refetch(); discover.refetch(); };
  const searchText = () => { if (text.trim()) router.navigate({ pathname: '/explore', params: { q: text.trim() } }); };
  const fromGallery = async () => {
    const picked = await pickImage('library');
    if (picked) { select(picked); router.push('/search/lens'); }
  };
  const user = useAuth((s) => s.user);
  const heroImage = r.compact ? 108 : r.wide ? 220 : Math.min(150, r.width * 0.36);
  const heroTextWidth = r.contentWidth - 40 - heroImage * 0.62;
  const tileW = r.wide ? 260 : Math.round(r.contentWidth * 0.62);
  const catSize = r.compact ? 66 : 76;
  const greeting = user?.display_name ? `Bonjour, ${user.display_name.split(' ')[0]}` : 'Bienvenue';

  return (
    <Screen tab back={false} onRefresh={refresh} refreshing={home.isRefetching || discover.isRefetching}>
      {/* Brand header */}
      <View style={styles.brandRow}>
        <View style={styles.brandMark}>
          <Image source={require('../../../assets/brand/emblem.png')} style={{ width: 30, height: 30 }} contentFit="contain" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.greeting}>{greeting}</Text>
          <Text style={[styles.brand, { fontSize: r.fs(20) }]}>MarocCraft <Text style={{ color: colors.goldDeep }}>Vision</Text></Text>
        </View>
        <IconButton icon={Heart} label="Mes favoris" onPress={() => router.push('/favorites')} />
      </View>

      {/* Search: text field + gallery + camera (cahier EF-M01) */}
      <View style={styles.search}>
        <Search size={20} color={colors.muted} />
        <TextInput value={text} onChangeText={setText} placeholder="Rechercher une création…" placeholderTextColor={colors.muted}
          style={styles.searchInput} returnKeyType="search" onSubmitEditing={searchText} accessibilityLabel="Rechercher une création" />
        <Pressable accessibilityRole="button" accessibilityLabel="Rechercher depuis la galerie" onPress={fromGallery} hitSlop={8}
          style={styles.searchIcon}>
          <ImageIcon size={20} color={colors.green} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Rechercher avec l’appareil photo" onPress={() => router.navigate('/scanner')}
          style={styles.searchCam}>
          <ScanSearch size={18} color={colors.white} />
        </Pressable>
      </View>

      {/* Hero */}
      <LinearGradient colors={[colors.green, colors.greenDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={[styles.hero, { minHeight: r.compact ? 220 : 240 }]}>
        <ZelligePattern opacity={0.16} tile={r.compact ? 48 : 56} />
        <Image source={require('../../../assets/illustrations/hero_arch.png')} contentFit="contain"
          style={[styles.heroImage, { width: heroImage, height: heroImage * 1.3 }]} />
        <View style={{ gap: 10, zIndex: 1, maxWidth: heroTextWidth }}>
          <Kicker color={colors.goldSoft}>Explorer le savoir-faire</Kicker>
          <Text style={[styles.heroTitle, { fontSize: r.fs(r.compact ? 23 : 27), lineHeight: r.fs(r.compact ? 28 : 33) }]}>
            L’artisanat marocain{'\n'}<Text style={{ color: colors.gold, fontFamily: fonts.serifItalic }}>à portée de regard.</Text>
          </Text>
          <Text style={[styles.heroText, { fontSize: r.fs(13.5) }]}>Une photo suffit pour retrouver des créations similaires.</Text>
        </View>
        <View style={{ zIndex: 1, marginTop: 14 }}>
          <Pressable accessibilityRole="button" onPress={() => router.navigate('/scanner')}
            style={({ pressed }) => [styles.heroButton, pressed && { transform: [{ scale: 0.97 }] }]}>
            <Camera size={18} color={colors.greenDeep} strokeWidth={2.3} />
            <Text style={styles.heroButtonText}>Rechercher par photo</Text>
          </Pressable>
        </View>
      </LinearGradient>


      {home.isLoading ? <ProductGridSkeleton count={4} /> : home.isError ? (
        <ErrorState message={errorMessage(home.error)} onRetry={home.refetch} />
      ) : home.data ? (
        <>
          <SectionTitle title="Nos savoir-faire" subtitle={`${home.data.catalog_size} créations artisanales`} action="Tout"
            onAction={() => router.navigate('/explore')} />
          <Carousel gap={r.compact ? 12 : 16}>
            {home.data.categories.map((c) => (
              <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name}
                onPress={() => router.navigate({ pathname: '/explore', params: { category: c.slug } })}
                style={({ pressed }) => [{ alignItems: 'center', gap: 8, width: catSize + 8 }, pressed && { opacity: 0.8 }]}>
                <View style={[styles.categoryImage, { width: catSize, height: catSize, borderRadius: catSize / 2 }]}>
                  {c.cover_url ? <Image source={{ uri: c.cover_url }} style={StyleSheet.absoluteFill} contentFit="cover" /> : null}
                </View>
                <Text numberOfLines={1} style={styles.categoryLabel}>{c.name}</Text>
              </Pressable>
            ))}
          </Carousel>

          <SectionTitle title="Découvertes" subtitle="Une sélection au hasard, renouvelée à chaque visite"
            action="Autres" onAction={() => discover.refetch()} />
          {discover.isLoading ? <ProductGridSkeleton count={r.columns * 2} /> : discover.isError ? (
            <ErrorState message={errorMessage(discover.error)} onRetry={discover.refetch} />
          ) : (
            <Grid data={discover.data?.results ?? []} keyExtractor={(p) => p.id} renderItem={(p) => (
              <ProductCard name={p.name} price={p.price_mad} imageUrl={p.thumbnail_url ?? p.image_url} subtitle={p.category.name}
                onPress={() => router.push(`/products/${p.id}`)} favorite={fav.isFavorite(p.id, p.is_favorite)}
                onToggleFavorite={() => fav.toggle(p.id, fav.isFavorite(p.id, p.is_favorite))} />
            )} />
          )}

          <SectionTitle title="Inspirations du moment" action="Tout voir" onAction={() => router.navigate('/explore')} />
          <Carousel>
            {home.data.inspirations.map((p) => (
              <ImageTile key={p.id} uri={p.image_url} label={p.name} sublabel={`${p.category.name} · ${p.region}`}
                width={tileW} height={Math.round(tileW * 0.68)} onPress={() => router.push(`/products/${p.id}`)} />
            ))}
          </Carousel>

          {home.data.featured_artisan ? (() => {
            const a = home.data.featured_artisan;
            return (
              <>
                <SectionTitle title="Artisan à la une" action="Découvrir" onAction={() => router.push(`/artisans/${a.id}`)} />
                <Pressable accessibilityRole="button" onPress={() => router.push(`/artisans/${a.id}`)}
                  style={({ pressed }) => [styles.artisanCard, pressed && { transform: [{ scale: 0.99 }] }]}>
                  <Avatar name={a.name} initials={a.initials} url={a.photo_url} size={r.compact ? 68 : 80} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text numberOfLines={1} style={[styles.artisanName, { fontSize: r.fs(17) }]}>{a.name}</Text>
                      {a.is_verified ? <BadgeCheck size={16} color={colors.green} /> : null}
                    </View>
                    <View style={styles.meta}>
                      <MapPin size={13} color={colors.muted} />
                      <Text numberOfLines={1} style={styles.muted}>{a.city} · {a.craft}</Text>
                    </View>
                    <View style={styles.meta}>
                      <Star size={13} color={colors.goldDeep} fill={colors.gold} />
                      <Text style={[styles.muted, { color: colors.goldDeep, fontFamily: fonts.sansBold }]}>
                        {a.rating.replace('.', ',')} · {a.creations_count} créations
                      </Text>
                    </View>
                  </View>
                  <View style={styles.arrow}><ArrowRight size={18} color={colors.white} /></View>
                </Pressable>
              </>
            );
          })() : null}

          {/* Signature footer: medina skyline from the vector kit */}
          <View style={styles.footer}>
            <Ornament width={140} />
            <Text style={styles.footerTitle}>Le savoir-faire marocain, de Fès à Tiznit</Text>
            <Text style={styles.footerText}>Chaque création est façonnée à la main par un artisan du Royaume.</Text>
            <View style={styles.skyline}>
              <Vector name="palm_silhouette" size={56} />
              <Vector name="medina_skyline" width={Math.min(r.contentWidth - 120, 220)} height={Math.min(r.contentWidth - 120, 220) / 2} />
              <Vector name="palm_silhouette" size={56} />
            </View>
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  brandMark: { width: 46, height: 46, borderRadius: 16, backgroundColor: colors.greenDeep, alignItems: 'center', justifyContent: 'center', ...shadows.sm },
  greeting: { fontFamily: fonts.sans, fontSize: 12.5, color: colors.muted },
  brand: { fontFamily: fonts.serif, color: colors.greenDark, letterSpacing: -0.3 },
  hero: { borderRadius: radius.lg, padding: 20, overflow: 'hidden', justifyContent: 'center', ...shadows.md },
  heroImage: { position: 'absolute', right: -10, bottom: -6 },
  heroTitle: { fontFamily: fonts.serif, color: colors.white, letterSpacing: -0.3 },
  heroText: { fontFamily: fonts.sans, color: colors.onDark, lineHeight: 20 },
  heroButton: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 8, backgroundColor: colors.gold,
    borderRadius: radius.pill, paddingHorizontal: 18, minHeight: 46, ...shadows.gold },
  heroButtonText: { fontFamily: fonts.sansExtrabold, fontSize: 14, color: colors.greenDeep },
  search: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, backgroundColor: colors.white, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border, paddingLeft: 18, paddingRight: 6, ...shadows.sm },
  searchInput: { flex: 1, fontFamily: fonts.sans, fontSize: 15, color: colors.text, minHeight: 44 },
  searchIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  searchCam: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  categoryImage: { backgroundColor: colors.sand, overflow: 'hidden', borderWidth: 3, borderColor: colors.white, ...shadows.sm },
  categoryLabel: { fontFamily: fonts.sansBold, fontSize: 12.5, color: colors.textSoft },
  artisanCard: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.white, borderRadius: radius.card,
    borderWidth: 1, borderColor: colors.border, padding: 14, ...shadows.sm },
  artisanName: { fontFamily: fonts.sansExtrabold, color: colors.text, flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  muted: { fontFamily: fonts.sans, fontSize: 13, color: colors.muted, flexShrink: 1 },
  footer: { alignItems: 'center', gap: 8, marginTop: 8, paddingTop: 8 },
  footerTitle: { fontFamily: fonts.serif, fontSize: 18, color: colors.greenDark, textAlign: 'center' },
  footerText: { fontFamily: fonts.sans, fontSize: 13, color: colors.muted, textAlign: 'center', maxWidth: 320 },
  skyline: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', opacity: 0.55, marginTop: 4 },
  arrow: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
});
