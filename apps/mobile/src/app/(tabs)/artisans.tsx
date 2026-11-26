import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ArrowRight, BadgeCheck, MapPin, Search, Star } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import { Screen } from '@/components/Screen';
import { ListRowSkeleton } from '@/components/Skeleton';
import { Avatar, EmptyState, ErrorState, Grid, Kicker, SectionTitle } from '@/components/ui';
import { useResponsive } from '@/theme/responsive';
import { colors, fonts, radius, shadows } from '@/theme/tokens';

const TINTS = [colors.sand, colors.greenSoft, colors.terracottaSoft];

export default function Artisans() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const r = useResponsive();
  useEffect(() => { const t = setTimeout(() => setDebounced(query.trim()), 350); return () => clearTimeout(t); }, [query]);
  const artisans = useQuery({ queryKey: ['artisans', debounced], queryFn: () => Api.artisans(debounced), placeholderData: keepPreviousData });
  const featured = artisans.data?.results.find((a) => a.is_featured && a.photo_url);
  const list = artisans.data?.results ?? [];

  return (
    <Screen tab variant="large" back={false} title="Artisans" subtitle="Les mains derrière les merveilles."
      onRefresh={artisans.refetch} refreshing={artisans.isRefetching}>
      {featured && !debounced ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Artisan à la une : ${featured.name}`}
          onPress={() => router.push(`/artisans/${featured.id}`)}
          style={({ pressed }) => [styles.hero, { height: r.compact ? 210 : r.wide ? 300 : 240 }, pressed && { transform: [{ scale: 0.99 }] }]}>
          <Image source={{ uri: featured.photo_url! }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" />
          <LinearGradient colors={['transparent', colors.scrimStrong]} start={{ x: 0, y: 0.3 }} end={{ x: 0, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.heroBody}>
            <View style={{ flex: 1, gap: 4 }}>
              <Kicker color={colors.goldSoft}>Artisan à la une</Kicker>
              <Text numberOfLines={1} style={[styles.heroName, { fontSize: r.fs(26) }]}>{featured.name}</Text>
              <Text style={styles.heroSub}>{featured.craft} · {featured.city}</Text>
            </View>
            <View style={styles.heroArrow}><ArrowRight size={20} color={colors.greenDeep} /></View>
          </View>
        </Pressable>
      ) : null}

      <View style={styles.search}>
        <Search size={19} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} placeholder="Rechercher un artisan ou une ville…"
          placeholderTextColor={colors.muted} style={styles.input} accessibilityLabel="Rechercher un artisan" />
      </View>

      <SectionTitle title="Tous les artisans" subtitle={artisans.data ? `${artisans.data.count} artisan(s)` : undefined} />

      {artisans.isLoading ? <ListRowSkeleton /> : artisans.isError ? (
        <ErrorState message={errorMessage(artisans.error)} onRetry={artisans.refetch} />
      ) : list.length === 0 ? (
        <EmptyState vector="artisan_market" title="Aucun artisan trouvé" text="Essayez un autre nom ou une autre ville." />
      ) : (
        <Grid data={list} columns={r.wide ? 2 : 1} keyExtractor={(a) => a.id} renderItem={(a) => (
          <Pressable accessibilityRole="button" accessibilityLabel={a.name} onPress={() => router.push(`/artisans/${a.id}`)}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.sandLight }]}>
            <Avatar name={a.name} initials={a.initials} url={a.photo_url} size={r.compact ? 54 : 62} tint={TINTS[a.id % TINTS.length]} />
            <View style={{ flex: 1, gap: 3 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text numberOfLines={1} style={[styles.name, { fontSize: r.fs(16) }]}>{a.name}</Text>
                {a.is_verified ? <BadgeCheck size={16} color={colors.green} accessibilityLabel="Artisan vérifié" /> : null}
              </View>
              <View style={styles.meta}>
                <MapPin size={13} color={colors.muted} />
                <Text numberOfLines={1} style={styles.muted}>{a.craft} · {a.city}</Text>
              </View>
              <View style={styles.meta}>
                <Star size={13} color={colors.goldDeep} fill={colors.gold} />
                <Text style={styles.gold}>{a.rating.replace('.', ',')} · {a.creations_count} création{a.creations_count > 1 ? 's' : ''}</Text>
              </View>
            </View>
            <ArrowRight size={20} color={colors.textSoft} />
          </Pressable>
        )} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.lg, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: colors.sand, ...shadows.md },
  heroBody: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, padding: 18 },
  heroName: { fontFamily: fonts.serif, color: colors.white },
  heroSub: { fontFamily: fonts.sans, fontSize: 13.5, color: colors.onDark },
  heroArrow: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, backgroundColor: colors.white, borderRadius: radius.pill,
    borderWidth: 1, borderColor: colors.border, paddingHorizontal: 18, ...shadows.sm },
  input: { flex: 1, fontFamily: fonts.sans, fontSize: 15, color: colors.text, minHeight: 44 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.white, borderRadius: radius.card,
    borderWidth: 1, borderColor: colors.border, padding: 14, ...shadows.sm },
  name: { fontFamily: fonts.sansExtrabold, color: colors.text, flexShrink: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  muted: { fontFamily: fonts.sans, fontSize: 13, color: colors.muted, flexShrink: 1 },
  gold: { fontFamily: fonts.sansBold, fontSize: 13, color: colors.goldDeep },
});
