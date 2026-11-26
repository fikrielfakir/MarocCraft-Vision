import { Redirect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { VECTORS, VectorName } from '@/assets/vectors.generated';
import { Ornament, Vector, ZelligePattern } from '@/components/Art';
import { Screen } from '@/components/Screen';
import { Grid } from '@/components/ui';
import { colors, fonts, radius } from '@/theme/tokens';

/** Development-only gallery of every bundled vector (design QA). */
export default function VectorGallery() {
  if (!__DEV__) return <Redirect href="/home" />;
  const names = Object.keys(VECTORS) as VectorName[];
  return (
    <Screen title={`Vecteurs (${names.length})`}>
      <View style={styles.pattern}><ZelligePattern opacity={0.3} /><Text style={styles.patternText}>ZelligePattern</Text></View>
      <Ornament />
      <Grid data={names} columns={3} keyExtractor={(n) => n} renderItem={(n, w) => (
        <View style={styles.cell}>
          <Vector name={n} size={w - 20} />
          <Text numberOfLines={1} style={styles.name}>{n}</Text>
        </View>
      )} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pattern: { height: 140, borderRadius: radius.card, backgroundColor: colors.greenDeep, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  patternText: { fontFamily: fonts.sansBold, color: colors.white },
  cell: { alignItems: 'center', gap: 4, backgroundColor: colors.white, borderRadius: radius.sm, padding: 8, borderWidth: 1, borderColor: colors.border },
  name: { fontFamily: fonts.sans, fontSize: 10, color: colors.muted },
});
