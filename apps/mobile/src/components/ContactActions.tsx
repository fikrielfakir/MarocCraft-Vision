import { Mail, MessageCircle, UserRound } from 'lucide-react-native';
import { Linking, StyleSheet, View } from 'react-native';

import { colors } from '@/theme/tokens';

import { toast } from './Toast';
import { Body, Button } from './ui';

/** Digits only, Moroccan local numbers (06…/07…) converted to the international 212 prefix for wa.me. */
export function whatsappNumber(phone: string): string | null {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 10) digits = `212${digits.slice(1)}`;
  return digits.length >= 9 ? digits : null;
}

async function open(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    toast('Impossible d’ouvrir cette application.', 'error');
  }
}

/**
 * Contact the artisan: WhatsApp first (what most Moroccan customers expect), e-mail second,
 * otherwise a link to the artisan profile.
 */
export function ContactActions({ phone, email, subject, onOpenProfile }: {
  phone?: string; email?: string; subject: string; onOpenProfile?: () => void;
}) {
  const wa = phone ? whatsappNumber(phone) : null;
  const message = `Bonjour, je vous contacte via MarocCraft Vision au sujet de : ${subject}`;
  if (!wa && !email) {
    return onOpenProfile ? (
      <Button label="Voir le profil de l’artisan" icon={UserRound} variant="secondary" onPress={onOpenProfile} />
    ) : (
      <Body muted size={13} style={{ textAlign: 'center' }}>Coordonnées de contact non renseignées pour cet artisan.</Body>
    );
  }
  return (
    <View style={styles.row}>
      {wa ? (
        <Button label="WhatsApp" icon={MessageCircle} style={[styles.flex, { backgroundColor: colors.whatsapp, borderColor: colors.whatsapp }]}
          onPress={() => open(`https://wa.me/${wa}?text=${encodeURIComponent(message)}`)} />
      ) : null}
      {email ? (
        <Button label={wa ? 'E-mail' : 'Contacter l’artisan'} icon={Mail} variant={wa ? 'secondary' : 'primary'} style={styles.flex}
          onPress={() => open(`mailto:${email}?subject=${encodeURIComponent(`MarocCraft Vision — ${subject}`)}&body=${encodeURIComponent(message)}`)} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
});
