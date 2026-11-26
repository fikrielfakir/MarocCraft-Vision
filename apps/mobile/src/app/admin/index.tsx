import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { AlertTriangle, ArrowRight, Box, Check, Clock, FlaskConical, ImageIcon, Layers, Plus } from 'lucide-react-native';
import { StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import { Screen } from '@/components/Screen';
import { Body, Button, ErrorState, Grid, Loading, SectionTitle, StatCard } from '@/components/ui';
import { useResponsive } from '@/theme/responsive';
import { colors, fonts, radius } from '@/theme/tokens';

export default function AdminDashboard() {
  const router = useRouter();
  const r = useResponsive();
  const dashboard = useQuery({ queryKey: ['dashboard'], queryFn: Api.dashboard });
  const d = dashboard.data;


  return (
    <Screen variant="large" title="Administration" onRefresh={dashboard.refetch} refreshing={dashboard.isRefetching}>
      <View style={{ gap: 4 }}>
        <Text style={styles.h1}>Tableau de bord</Text>
        <Body muted>Vue d’ensemble de votre catalogue.</Body>
      </View>
      {dashboard.isLoading ? <Loading /> : dashboard.isError || !d ? (
        <ErrorState message={errorMessage(dashboard.error)} onRetry={dashboard.refetch} />
      ) : (
        <>
          <Grid columns={r.wide ? 3 : 2} keyExtractor={(x) => x.label} data={[
            { icon: Box, value: String(d.products), label: 'Produits', tone: 'green' as const },
            { icon: Layers, value: String(d.categories), label: 'Catégories', tone: 'gold' as const },
            { icon: ImageIcon, value: `${d.images_indexed}/${d.images_total}`, label: 'Images indexées', tone: 'green' as const },
            { icon: Clock, value: String(d.jobs_pending), label: 'Indexations en attente', tone: 'gold' as const },
            { icon: AlertTriangle, value: String(d.jobs_failed), label: 'Échecs', tone: 'terracotta' as const },
            { icon: Check, value: d.indexing_success_rate === null ? '—' : `${Math.round(d.indexing_success_rate * 100)} %`,
              label: 'Taux de succès', tone: 'green' as const },
          ]} renderItem={(x) => <StatCard icon={x.icon} value={x.value} label={x.label} tone={x.tone} />} />
          <Button label="Gérer les produits" icon={ArrowRight} onPress={() => router.push('/admin/products')} />
          <View style={styles.row}>
            <Button label="Nouveau produit" icon={Plus} variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/admin/new-product')} />
            <Button label="Labo IA" icon={FlaskConical} variant="secondary" style={{ flex: 1 }} onPress={() => router.push('/admin/lab')} />
          </View>
          <SectionTitle title="Activité récente" />
          <View style={styles.card}>
            {d.recent_activity.length === 0 ? <Body muted>Aucune activité enregistrée.</Body> : d.recent_activity.map((a, i) => (
              <View key={a.id} style={[styles.activity, i < d.recent_activity.length - 1 && { borderBottomWidth: 1, borderColor: colors.border }]}>
                <Text style={styles.activityTitle}>{a.summary || a.action}</Text>
                <Text style={styles.small}>{a.actor ?? 'Système'} · {new Date(a.created_at).toLocaleString('fr-FR')}</Text>
              </View>
            ))}
          </View>
          {d.products_pending_review ? (
            <Body muted>{d.products_pending_review} produit(s) d’artisans en attente de validation.</Body>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  h1: { fontFamily: fonts.serif, fontSize: 32, color: colors.text },
  row: { flexDirection: 'row', gap: 12 },
  card: { backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 16 },
  activity: { paddingVertical: 12, gap: 2 },
  activityTitle: { fontFamily: fonts.sansBold, fontSize: 15, color: colors.text },
  small: { fontFamily: fonts.sans, fontSize: 13, color: colors.muted },
});
