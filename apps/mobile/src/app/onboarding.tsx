import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { VectorName } from '@/assets/vectors.generated';
import { Ornament, Vector } from '@/components/Art';
import { Body, Button, Title } from '@/components/ui';
import { usePrefs } from '@/store/prefs';
import { colors, fonts, radius } from '@/theme/tokens';


const STEPS: { vector: VectorName; title: string; text: string }[] = [
  { vector: 'scan_photo', title: 'Photographiez', text: 'Prenez en photo une création artisanale qui vous inspire.' },
  { vector: 'analysis_ai', title: 'L’IA compare', text: 'Notre intelligence artificielle analyse les formes, les couleurs et les motifs.' },
  { vector: 'artisan_market', title: 'Rencontrez les artisans', text: 'Découvrez les pièces similaires et les mains qui les façonnent.' },
];

export default function Onboarding() {
  const router = useRouter();
  const completeOnboarding = usePrefs((s) => s.completeOnboarding);
  const finish = async () => {
    await completeOnboarding();
    router.replace('/home');
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.ivory }}>
      <ScrollView contentContainerStyle={styles.content}>
        <Image source={require('../../assets/illustrations/hero_arch.png')} style={styles.hero} contentFit="contain"
          accessibilityLabel="Arche marocaine donnant sur la Koutoubia" />
        <Title size={30} style={{ textAlign: 'center' }}>L’artisanat marocain,{'\n'}
          <Text style={{ color: colors.terracotta, fontFamily: fonts.serifItalic }}>à portée de regard.</Text>
        </Title>
        <Ornament width={150} />
        <View style={{ gap: 12, alignSelf: 'stretch' }}>
          {STEPS.map(({ vector, title, text }) => (
            <View key={title} style={styles.step}>
              <Vector name={vector} size={64} />
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>{title}</Text>
                <Body muted style={{ fontSize: 14 }}>{text}</Body>
              </View>
            </View>
          ))}
        </View>
        <Button label="Commencer" onPress={finish} style={{ alignSelf: 'stretch' }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 24, gap: 22, alignItems: 'center', maxWidth: 560, width: '100%', alignSelf: 'center' },
  hero: { width: '100%', height: 300 },
  step: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: colors.white, borderRadius: radius.card,
    borderWidth: 1, borderColor: colors.border, padding: 14 },

  stepTitle: { fontFamily: fonts.sansBold, fontSize: 16, color: colors.text },
});
