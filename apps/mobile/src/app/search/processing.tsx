import { Image } from 'expo-image';
import { useMutation } from '@tanstack/react-query';
import { isCancel } from 'axios';
import { Redirect, useRouter } from 'expo-router';
import { Check, Circle, Layers, LoaderCircle, Palette } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import { Screen } from '@/components/Screen';
import { Body, Button } from '@/components/ui';
import { canUseLab, useAuth } from '@/store/auth';
import { useSearch } from '@/store/search';
import { colors, fonts, radius } from '@/theme/tokens';

/**
 * Real request lifecycle: upload progress comes from axios, then the server
 * extracts features and ranks the catalog. No simulated percentages.
 */
export default function Processing() {
  const router = useRouter();
  const expert = canUseLab(useAuth((s) => s.user));
  const { image, model, filters, status, progress, result, error, patch } = useSearch();
  const controller = useRef<AbortController | null>(null);

  // The upload is cancelled if the user leaves; a mutation never runs twice concurrently from this screen.
  const search = useMutation({
    mutationFn: () => {
      controller.current?.abort();
      controller.current = new AbortController();
      patch({ status: 'uploading', progress: 0, error: null, result: null });
      return Api.visualSearch(image!, {
        model, filters, signal: controller.current.signal,
        onUpload: (p) => patch({ progress: p, status: p >= 1 ? 'processing' : 'uploading' }),
      });
    },
    onSuccess: (res) => {
      patch({ status: 'success', result: res });
      router.replace('/search/results');
    },
    onError: (e) => { if (!isCancel(e)) patch({ status: 'error', error: errorMessage(e) }); },
  });

  useEffect(() => {
    if (image) search.mutate();
    return () => controller.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per visit
  }, []);

  if (!image) return <Redirect href="/scanner" />;

  const uploaded = status === 'processing' || status === 'success';
  const done = status === 'success';
  const steps = [
    { label: "Envoi de l'image", done: uploaded, active: status === 'uploading' },
    { label: expert ? 'Extraction des caractéristiques (CNN)' : 'Analyse des formes, couleurs et motifs', done, active: status === 'processing' },
    { label: 'Recherche de similarités', done, active: status === 'processing' },
  ];

  return (
    <Screen title="Analyse de l’image" subtitle="Nous analysons les détails de votre création…">
      <View style={styles.ringWrap}>
        <View style={[styles.ring, done && { borderColor: colors.green }]}>
          <Image source={{ uri: image.uri }} style={styles.image} contentFit="contain" />
        </View>
      </View>

      {status === 'error' ? (
        <View style={{ gap: 14 }}>
          <Text style={[styles.status, { color: colors.danger }]}>L’analyse n’a pas abouti</Text>
          <Body muted style={{ textAlign: 'center' }}>{error}</Body>
          <Button label="Réessayer" loading={search.isPending} onPress={() => search.mutate()} />
          <Button label="Choisir une autre photo" variant="secondary" onPress={() => router.replace('/scanner')} />
        </View>
      ) : (
        <>
          <View style={{ gap: 10, alignItems: 'center' }}>
            <Text style={styles.status}>{done ? 'Analyse terminée' : status === 'uploading' ? 'Envoi en cours…' : 'Analyse en cours…'}</Text>
            {status === 'uploading' ? (
              <View style={styles.bar}><View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} /></View>
            ) : !done ? <ActivityIndicator color={colors.green} /> : null}
          </View>

          {result ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Caractéristiques détectées</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={styles.feature}>
                  <Layers size={22} color={colors.green} />
                  <Text style={styles.featureText}>
                    {result.analysis.predicted_category
                      ? `${result.analysis.predicted_category.name} (${Math.round(result.analysis.predicted_category.confidence * 100)} %)`
                      : 'Catégorie incertaine'}
                  </Text>
                </View>
                <View style={styles.feature}>
                  <Palette size={22} color={colors.green} />
                  <View style={{ flexDirection: 'row', gap: 4 }}>
                    {result.analysis.dominant_colors.map((c) => (
                      <View key={c} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: c, borderWidth: 1, borderColor: colors.border }} />
                    ))}
                  </View>
                  <Text style={styles.featureText}>Couleurs</Text>
                </View>
              </View>
              <Body muted style={{ fontSize: 12 }}>
                {result.model.name} · {result.search.duration_ms} ms · {result.search.returned_count} résultat(s)
              </Body>
            </View>
          ) : null}

          <View style={styles.steps}>
            {steps.map((s) => (
              <View key={s.label} style={styles.step}>
                {s.done ? <Check size={18} color={colors.green} /> : s.active ? <LoaderCircle size={18} color={colors.gold} /> : <Circle size={16} color={colors.muted} />}
                <Text style={[styles.stepText, s.done && { color: colors.green }, s.active && { color: colors.terracotta }]}>{s.label}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  ringWrap: { alignItems: 'center', paddingVertical: 8 },
  ring: { width: 250, height: 250, borderRadius: 125, borderWidth: 8, borderColor: colors.greenSoft, backgroundColor: colors.sandLight,
    overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  image: { width: 200, height: 200 },
  status: { fontFamily: fonts.sansExtrabold, fontSize: 18, color: colors.text, textAlign: 'center' },
  bar: { width: '80%', height: 8, borderRadius: 4, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: 8, backgroundColor: colors.green },
  card: { backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 12 },
  cardTitle: { fontFamily: fonts.sansExtrabold, fontSize: 16, color: colors.text },
  feature: { flex: 1, backgroundColor: colors.sandLight, borderRadius: radius.md, padding: 12, alignItems: 'center', gap: 6 },
  featureText: { fontFamily: fonts.sans, fontSize: 13, color: colors.text, textAlign: 'center' },
  steps: { backgroundColor: colors.sand, borderRadius: radius.card, padding: 16, gap: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepText: { fontFamily: fonts.sans, fontSize: 14, color: colors.muted },
});
