import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BadgeCheck, MapPin } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import { ContactActions } from '@/components/ContactActions';
import { ZelligePattern } from '@/components/Art';
import { Screen } from '@/components/Screen';
import { Avatar, Body, ErrorState, Loading, SectionTitle } from '@/components/ui';
import { colors, fonts, radius } from '@/theme/tokens';

export default function ArtisanProfile() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const artisan = useQuery({ queryKey: ['artisan', id], queryFn: () => Api.artisan(id) });
  const a = artisan.data;

  return (
    <Screen title="Profil artisan">
      {artisan.isLoading ? <Loading /> : artisan.isError || !a ? (
        <ErrorState message={errorMessage(artisan.error)} onRetry={artisan.refetch} />
      ) : (
        <>
          <View>
            <View style={styles.cover}>
              {!a.photo_url ? <ZelligePattern opacity={0.35} tile={52} /> : null}
              {a.photo_url ? <Image source={{ uri: a.photo_url }} style={StyleSheet.absoluteFill} contentFit="cover" contentPosition="top" /> : null}
            </View>
            <View style={styles.avatar}><Avatar name={a.name} initials={a.initials} url={a.photo_url} size={104} /></View>
            {a.is_verified ? (
              <View style={styles.verified}>
                <BadgeCheck size={16} color={colors.green} />
                <Text style={styles.verifiedText}>Artisan vérifié</Text>
              </View>
            ) : null}
          </View>
          <View style={{ gap: 6, marginTop: a.is_verified ? 0 : 36 }}>
            <Text style={styles.name}>{a.name}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <MapPin size={16} color={colors.muted} />
              <Text style={styles.muted}>{a.city}, Maroc · {a.craft}</Text>
            </View>
          </View>
          <View style={styles.stats}>
            <Stat value={`${a.years_experience}+`} label="Années d’expérience" />
            <Stat value={String(a.creations_count)} label="Créations" />
            <Stat value={`${a.rating.replace('.', ',')} ★`} label={`${a.reviews_count} avis`} />
          </View>
          <View style={{ gap: 8 }}>
            <Text style={styles.h2}>À propos de l’artisan</Text>
            <Body muted>{a.biography}</Body>
          </View>
          {a.products.length ? (
            <>
              <SectionTitle title="Ses créations" />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {a.products.map((p) => (
                  <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.name}
                    onPress={() => router.push(`/products/${p.id}`)} style={styles.thumb}>
                    {p.image_url ? <Image source={{ uri: p.image_url }} style={StyleSheet.absoluteFill} contentFit="contain" /> : null}
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}
          <ContactActions phone={a.contact_phone} email={a.contact_email} subject={a.name} />
        </>
      )}
    </Screen>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 4 }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { height: 240, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.sand },
  avatar: { position: 'absolute', left: 20, bottom: -48, borderRadius: 60, borderWidth: 4, borderColor: colors.white },
  verified: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', marginTop: 12 },
  verifiedText: { fontFamily: fonts.sansBold, fontSize: 14, color: colors.green },
  name: { fontFamily: fonts.serif, fontSize: 30, color: colors.text, marginTop: 8 },
  muted: { fontFamily: fonts.sans, fontSize: 15, color: colors.muted },
  stats: { flexDirection: 'row', backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border,
    paddingVertical: 18 },
  statValue: { fontFamily: fonts.sansExtrabold, fontSize: 22, color: colors.text },
  statLabel: { fontFamily: fonts.sans, fontSize: 12, color: colors.muted, textAlign: 'center' },
  h2: { fontFamily: fonts.sansExtrabold, fontSize: 19, color: colors.text },
  thumb: { width: '31.5%', aspectRatio: 1.2, borderRadius: radius.card, backgroundColor: colors.sand, overflow: 'hidden' },
});
