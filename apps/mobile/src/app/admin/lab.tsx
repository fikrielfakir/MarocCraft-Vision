import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCheck, CircleHelp, Layers, Play, TrendingUp } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import type { EvaluationRun } from '@/api/types';
import { Vector } from '@/components/Art';
import { Screen } from '@/components/Screen';
import { Body, Button, Chip, EmptyState, ErrorState, IconButton, Loading, StatCard } from '@/components/ui';
import { colors, fonts, radius } from '@/theme/tokens';

const SERIES = [colors.green, colors.gold, colors.terracotta, colors.sage];
const METRICS = [
  { key: 'precision_at_5', label: 'P@5' },
  { key: 'recall_at_10', label: 'R@10' },
  { key: 'mrr', label: 'MRR' },
] as const;
const fmt = (v: number) => v.toFixed(2).replace('.', ',');

/** Picks the most accurate model; prefers a faster one when MRR is within 0.02. */
function recommend(runs: EvaluationRun[]) {
  if (!runs.length) return null;
  const best = [...runs].sort((a, b) => b.metrics.mrr - a.metrics.mrr)[0];
  const faster = runs.filter((r) => best.metrics.mrr - r.metrics.mrr <= 0.02)
    .sort((a, b) => a.metrics.latency_mean_ms - b.metrics.latency_mean_ms)[0];
  return faster ?? best;
}

export default function Lab() {
  const qc = useQueryClient();
  const [help, setHelp] = useState(false);
  const summary = useQuery({ queryKey: ['lab'], queryFn: () => Api.evaluationSummary('v1') });
  const models = useQuery({ queryKey: ['models'], queryFn: Api.models });
  const runs = summary.data?.runs ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const rec = recommend(runs);
  const current = runs.find((r) => r.model_version === (selected ?? rec?.model_version)) ?? runs[0];
  const start = useMutation({
    mutationFn: (model: string) => Api.startEvaluation(model, 'v1'),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['lab'] }),
  });


  const runnable = (models.data ?? []).filter((m) => m.searchable);

  return (
    <Screen variant="large" title="Laboratoire IA" subtitle="Évaluation et comparaison des modèles de recherche visuelle."
      right={<IconButton icon={CircleHelp} label="Définitions" onPress={() => setHelp((v) => !v)} />}
      onRefresh={summary.refetch} refreshing={summary.isRefetching}>
      {help ? (
        <View style={styles.help}>
          <Vector name="comparison_metrics" size={88} style={{ alignSelf: 'center' }} />
          <Body style={{ fontSize: 13 }}><Text style={styles.bold}>P@5</Text> : part des 5 premiers résultats de la même catégorie que la requête.</Body>
          <Body style={{ fontSize: 13 }}><Text style={styles.bold}>R@10</Text> : part des produits pertinents retrouvés dans le top 10.</Body>
          <Body style={{ fontSize: 13 }}><Text style={styles.bold}>MRR</Text> : moyenne de 1/rang du produit exact photographié.</Body>
          <Body muted style={{ fontSize: 12 }}>Requêtes : images du catalogue recadrées, tournées, assombries, sur fond coloré ou floues (jeu « v1 »).</Body>
        </View>
      ) : null}

      {summary.isLoading ? <Loading /> : summary.isError ? (
        <ErrorState message={errorMessage(summary.error)} onRetry={summary.refetch} />
      ) : runs.length === 0 ? (
        <EmptyState vector="ai_processing" title="Aucune évaluation"
          text="Lancez-en une ci-dessous ou exécutez « python manage.py run_evaluation »." />
      ) : current ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {runs.map((r) => <Chip key={r.model_version} label={r.model_name} active={r.model_version === current.model_version}
              onPress={() => setSelected(r.model_version)} />)}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <StatCard icon={TrendingUp} value={fmt(current.metrics.precision_at_5)} label="P@5" />
            <StatCard icon={CheckCheck} value={fmt(current.metrics.recall_at_10)} label="R@10" />
            <StatCard icon={Layers} value={fmt(current.metrics.mrr)} label="MRR" />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={styles.latency}><Text style={styles.small}>Latence moyenne</Text><Text style={styles.latencyValue}>{Math.round(current.metrics.latency_mean_ms)} ms</Text></View>
            <View style={styles.latency}><Text style={styles.small}>P95</Text><Text style={styles.latencyValue}>{Math.round(current.metrics.latency_p95_ms)} ms</Text></View>
          </View>

          <View style={styles.chart}>
            <Text style={styles.h2}>Comparaison des modèles</Text>
            <Text style={styles.small}>Précision · Rappel · Rang réciproque — {current.query_count} requêtes</Text>
            <View style={styles.bars}>
              {METRICS.map((m) => (
                <View key={m.key} style={styles.group}>
                  <View style={styles.groupBars}>
                    {runs.map((r, i) => (
                      <View key={r.model_version} accessibilityLabel={`${r.model_name} ${m.label} ${fmt(r.metrics[m.key])}`}
                        style={[styles.bar, { height: `${Math.max(2, r.metrics[m.key] * 100)}%`, backgroundColor: SERIES[i % SERIES.length] }]} />
                    ))}
                  </View>
                  <Text style={styles.groupLabel}>{m.label}</Text>
                </View>
              ))}
            </View>
            <View style={styles.legend}>
              {runs.map((r, i) => (
                <View key={r.model_version} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: SERIES[i % SERIES.length] }} />
                  <Text style={[styles.small, { color: SERIES[i % SERIES.length] }]}>{r.model_name}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.chart}>
            <Text style={styles.h2}>Robustesse ({current.model_name})</Text>
            {Object.entries(current.breakdown).map(([name, m]) => (
              <View key={name} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Text style={[styles.small, { width: 96 }]}>{name.replace('_', ' ')}</Text>
                <View style={styles.track}><View style={[styles.fill, { width: `${m.mrr * 100}%` }]} /></View>
                <Text style={[styles.small, { width: 40, textAlign: 'right' }]}>{fmt(m.mrr)}</Text>
              </View>
            ))}
          </View>

          {rec ? (
            <View style={styles.rec}>
              <Text style={styles.recTitle}>Modèle recommandé : {rec.model_name}</Text>
              <Body muted style={{ fontSize: 14 }}>
                MRR {fmt(rec.metrics.mrr)} pour une latence moyenne de {Math.round(rec.metrics.latency_mean_ms)} ms — meilleur équilibre
                entre précision et rapidité mesuré sur ce jeu d’évaluation.
              </Body>
            </View>
          ) : null}
        </>
      ) : null}

      {runnable.length ? (
        <View style={{ gap: 8 }}>
          <Text style={styles.h2}>Lancer une évaluation</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {runnable.map((m) => (
              <Button key={m.version} label={m.name} icon={Play} variant="secondary" loading={start.isPending && start.variables === m.version}
                disabled={start.isPending} onPress={() => start.mutate(m.version)} />
            ))}
          </View>
          {start.isPending ? <Body muted style={{ fontSize: 13 }}>Évaluation en cours sur le serveur (peut prendre une minute)…</Body> : null}
          {start.isError ? <Text style={{ color: colors.danger }}>{errorMessage(start.error)}</Text> : null}
          {start.data?.status === 'failed' ? <Text style={{ color: colors.danger }}>{start.data.error_message}</Text> : null}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  help: { backgroundColor: colors.sand, borderRadius: radius.card, padding: 14, gap: 6 },
  bold: { fontWeight: '800' },
  small: { fontFamily: fonts.sans, fontSize: 13, color: colors.muted },
  latency: { flex: 1, backgroundColor: colors.sand, borderRadius: radius.md, padding: 14, gap: 4 },
  latencyValue: { fontFamily: fonts.sansExtrabold, fontSize: 20, color: colors.text },
  chart: { backgroundColor: colors.white, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border, padding: 18, gap: 12 },
  h2: { fontFamily: fonts.sansExtrabold, fontSize: 18, color: colors.text },
  bars: { flexDirection: 'row', justifyContent: 'space-around', height: 220, borderBottomWidth: 1, borderColor: colors.border, paddingTop: 8 },
  group: { flex: 1, alignItems: 'center' },
  groupBars: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  bar: { width: 18, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  groupLabel: { fontFamily: fonts.sansExtrabold, fontSize: 14, color: colors.text, paddingVertical: 6 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'center' },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: colors.sand, overflow: 'hidden' },
  fill: { height: 10, backgroundColor: colors.green },
  rec: { backgroundColor: colors.greenSoft, borderRadius: radius.lg, padding: 18, gap: 6 },
  recTitle: { fontFamily: fonts.sansExtrabold, fontSize: 18, color: colors.greenDark },
});
