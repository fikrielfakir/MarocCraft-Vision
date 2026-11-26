import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { Camera, CheckCircle2, CircleHelp, ImageIcon, RefreshCw, Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Api } from '@/api/endpoints';
import { Vector } from '@/components/Art';
import { Screen } from '@/components/Screen';
import { Body, Button, Chip, IconButton, SectionTitle } from '@/components/ui';
import { pickImage } from '@/components/usePickImage';
import { canUseLab, useAuth } from '@/store/auth';
import { useSearch } from '@/store/search';
import { colors, fonts, radius } from '@/theme/tokens';

export default function Scanner() {
  const router = useRouter();
  const { image, select, model, setModel } = useSearch();
  const [help, setHelp] = useState(false);
  const discover = useQuery({ queryKey: ['home'], queryFn: Api.home });
  const models = useQuery({ queryKey: ['models'], queryFn: Api.models });

  const choose = async (source: 'camera' | 'library') => {
    const picked = await pickImage(source);
    if (picked) select(picked);
  };

  const searchable = (models.data ?? []).filter((m) => m.searchable);
  // Model choice is a research tool: only lab roles see it.
  const expert = canUseLab(useAuth((st) => st.user));

  return (
    <Screen tab variant="large" back={!!image} title="Recherche visuelle"
      subtitle={image ? 'Votre photo est prête pour l’analyse.' : 'Une photo suffit pour trouver votre inspiration.'}
      right={<IconButton icon={CircleHelp} label="Conseils" onPress={() => setHelp((v) => !v)} />}>
      {help ? (
        <View style={styles.tips}>
          <Text style={styles.tipsTitle}>Conseils pour une bonne recherche</Text>
          {['Photographiez un seul objet.', 'Choisissez un arrière-plan simple.', 'Utilisez une photo bien éclairée.'].map((t) => (
            <Body key={t} muted style={{ fontSize: 14 }}>✓ {t}</Body>
          ))}
        </View>
      ) : null}

      {image ? (
        <>
          <View style={styles.preview}>
            <Image source={{ uri: image.uri }} style={StyleSheet.absoluteFill} contentFit="contain" accessibilityLabel="Photo sélectionnée" />
            <View style={{ position: 'absolute', top: 12, right: 12 }}>
              <IconButton icon={X} label="Retirer la photo" onPress={() => select(null)} style={{ backgroundColor: colors.white }} />
            </View>
            <Pressable accessibilityRole="button" onPress={() => choose('library')} style={styles.replace}>
              <RefreshCw size={16} color={colors.text} />
              <Text style={styles.replaceText}>Remplacer l’image</Text>
            </Pressable>
          </View>
          <View style={styles.ready}>
            <CheckCircle2 size={24} color={colors.green} />
            <Text style={styles.readyText}>Votre image est prête</Text>
          </View>
          {expert && searchable.length > 1 ? (
            <View style={{ gap: 8 }}>
              <Text style={styles.label}>Modèle d’analyse</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Chip label="Par défaut" active={!model} onPress={() => setModel(undefined)} />
                {searchable.map((m) => (
                  <Chip key={m.version} label={m.name} active={model === m.version} onPress={() => setModel(m.version)} />
                ))}
              </View>
            </View>
          ) : null}
          <Button label="Trouver des créations similaires" icon={Search} onPress={() => router.push('/search/processing')} />
          <View style={styles.info}>
            <Text style={styles.infoTitle}>Notre IA recherche pour vous</Text>
            <Body muted style={{ fontSize: 14 }}>
              Nous comparons la forme, les couleurs, la matière et les motifs de votre photo à toutes les créations du catalogue.
            </Body>
          </View>
        </>
      ) : (
        <>
          <Pressable accessibilityRole="button" accessibilityLabel="Importer une photo" onPress={() => choose('library')} style={styles.drop}>
            <Vector name="camera_upload" size={120} />
            <Text style={styles.dropTitle}>Importez une photo de votre produit</Text>
            <Body muted style={{ fontSize: 13, textAlign: 'center' }}>Découvrez des créations visuellement similaires.</Body>
          </Pressable>
          <Button label="Prendre une photo" icon={Camera} onPress={() => choose('camera')} />
          <Button label="Choisir une image" icon={ImageIcon} variant="secondary" onPress={() => choose('library')} />
          <Body muted style={{ textAlign: 'center', fontSize: 13 }}>✓ JPG, PNG, WebP · Image nette recommandée</Body>
          {discover.data?.inspirations.length ? (
            <>
              <SectionTitle title="À découvrir" action="Explorer" onAction={() => router.navigate('/explore')} />
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                {discover.data.inspirations.map((p) => (
                  <Pressable key={p.id} accessibilityRole="button" accessibilityLabel={p.name}
                    onPress={() => router.push(`/products/${p.id}`)} style={styles.thumb}>
                    {p.image_url ? <Image source={{ uri: p.image_url }} style={StyleSheet.absoluteFill} contentFit="contain" /> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  tips: { backgroundColor: colors.sand, borderRadius: radius.card, padding: 16, gap: 6 },
  tipsTitle: { fontFamily: fonts.sansExtrabold, fontSize: 16, color: colors.text },
  preview: { aspectRatio: 0.95, backgroundColor: colors.sand, borderRadius: radius.lg, overflow: 'hidden' },
  replace: { position: 'absolute', bottom: 16, alignSelf: 'center', flexDirection: 'row', gap: 8, alignItems: 'center',
    backgroundColor: colors.white, borderRadius: radius.pill, paddingHorizontal: 16, minHeight: 44 },
  replaceText: { fontFamily: fonts.sansBold, fontSize: 14, color: colors.text },
  ready: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  readyText: { fontFamily: fonts.sansBold, fontSize: 17, color: colors.green },
  label: { fontFamily: fonts.sansBold, fontSize: 14, color: colors.text },
  info: { backgroundColor: colors.greenSoft, borderRadius: radius.card, padding: 16, gap: 6 },
  infoTitle: { fontFamily: fonts.sansExtrabold, fontSize: 16, color: colors.greenDark },
  drop: { minHeight: 190, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.gold,
    backgroundColor: colors.sandLight, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 20 },
  dropTitle: { fontFamily: fonts.sansExtrabold, fontSize: 17, color: colors.text, textAlign: 'center' },
  thumb: { width: 110, height: 110, borderRadius: radius.card, backgroundColor: colors.sand, overflow: 'hidden' },
});
