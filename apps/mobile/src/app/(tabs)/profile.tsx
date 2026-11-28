import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
  ChevronRight, CircleHelp, FlaskConical, Heart, LayoutDashboard, LogIn, LogOut, LucideIcon, PackagePlus, Server, ShieldCheck,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getApiUrl } from '@/api/client';
import { Ornament, Vector, ZelligePattern } from '@/components/Art';
import { Screen } from '@/components/Screen';
import { ConfirmDialog } from '@/components/Sheet';
import { toast } from '@/components/Toast';
import { Avatar, Body, Button, Kicker } from '@/components/ui';
import { canUseLab, isAdmin, useAuth } from '@/store/auth';
import { useGuestFavorites } from '@/store/favorites';
import { useResponsive } from '@/theme/responsive';
import { colors, fonts, radius, shadows } from '@/theme/tokens';

const ROLE_LABEL = { user: 'Utilisateur', artisan: 'Artisan', admin: 'Administrateur', researcher: 'Chercheur' } as const;

type Item = { icon: LucideIcon; label: string; hint?: string; value?: string; onPress: () => void; show: boolean; tone?: string };

export default function Profile() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const guestCount = useGuestFavorites((s) => s.ids.length);
  const [about, setAbout] = useState(false);
  const [confirmLogout, setConfirmLogout] = useState(false);
  const { fs, compact } = useResponsive();

  const groups: { title: string; items: Item[] }[] = [
    {
      title: 'Mon espace',
      items: [
        { icon: Heart, label: 'Mes favoris', hint: 'Vos créations enregistrées', value: String(user ? user.favorites_count : guestCount),
          onPress: () => router.push('/favorites'), show: true, tone: colors.terracotta },
        { icon: PackagePlus, label: 'Mes produits', hint: 'Proposer une nouvelle création', onPress: () => router.push('/admin/new-product'),
          show: user?.role === 'artisan' },
      ],
    },
    {
      title: 'Gestion',
      items: [
        { icon: LayoutDashboard, label: 'Administration', hint: 'Catalogue et indexation', onPress: () => router.push('/admin'), show: isAdmin(user) },
        { icon: FlaskConical, label: 'Laboratoire IA', hint: 'Évaluer les modèles', onPress: () => router.push('/admin/lab'),
          show: canUseLab(user), tone: colors.goldDeep },
      ],
    },
    {
      title: 'Informations',
      items: [
        { icon: Server, label: 'Serveur', hint: getApiUrl().replace(/^https?:\/\//, '').replace(/\/api\/v\d+$/, ''),
          onPress: () => router.push('/settings'), show: true },
        { icon: ShieldCheck, label: 'Confidentialité', hint: 'Vos photos ne sont pas conservées', onPress: () => setAbout((v) => !v), show: true },
        { icon: CircleHelp, label: 'À propos', hint: 'Comment fonctionne la recherche', onPress: () => setAbout((v) => !v), show: true },
      ],
    },
  ];

  return (
    <Screen tab variant="large" title="Profil" back={false}>
      <LinearGradient colors={[colors.green, colors.greenDeep]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.identity}>
        <ZelligePattern opacity={0.14} tile={48} />
        <Avatar name={user?.display_name || 'Invité'} initials={user?.initials ?? '?'} size={compact ? 64 : 76} tint={colors.goldSoft} ring />
        <View style={{ flex: 1, gap: 3 }}>
          <Kicker color={colors.goldSoft}>{user ? ROLE_LABEL[user.role] : 'Mode invité'}</Kicker>
          <Text numberOfLines={1} style={[styles.name, { fontSize: fs(22) }]}>{user ? user.display_name || user.email : 'Invité'}</Text>
          <Text numberOfLines={1} style={styles.email}>{user ? user.email : 'Recherche visuelle sans compte'}</Text>
        </View>
      </LinearGradient>

      {!user ? (
        <Button label="Se connecter ou créer un compte" icon={LogIn} onPress={() => router.push('/login')} />
      ) : null}

      {groups.map((g) => {
        const visible = g.items.filter((i) => i.show);
        if (!visible.length) return null;
        return (
          <View key={g.title} style={{ gap: 8 }}>
            <Text style={styles.groupTitle}>{g.title}</Text>
            <View style={styles.menu}>
              {visible.map(({ icon: Icon, label, hint, value, onPress, tone }, idx) => (
                <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
                  style={({ pressed }) => [styles.item, idx < visible.length - 1 && styles.divider, pressed && { backgroundColor: colors.sandLight }]}>
                  <View style={[styles.iconTile, { backgroundColor: tone ? `${tone}1A` : colors.greenSoft }]}>
                    <Icon size={20} color={tone ?? colors.green} strokeWidth={2.2} />
                  </View>
                  <View style={{ flex: 1, gap: 1 }}>
                    <Text style={[styles.itemLabel, { fontSize: fs(15) }]}>{label}</Text>
                    {hint ? <Text numberOfLines={1} style={styles.hint}>{hint}</Text> : null}
                  </View>
                  {value ? <View style={styles.pill}><Text style={styles.pillText}>{value}</Text></View> : null}
                  <ChevronRight size={18} color={colors.muted} />
                </Pressable>
              ))}
            </View>
          </View>
        );
      })}

      {about ? (
        <View style={styles.about}>
          <Text style={styles.aboutTitle}>À propos & confidentialité</Text>
          <Body muted size={13.5}>
            MarocCraft Vision retrouve des créations artisanales visuellement similaires grâce à la recherche d’images par le contenu
            (CBIR) : un réseau de neurones pré-entraîné (MobileNetV2) transforme chaque photo en vecteur, comparé par similarité cosinus
            aux vecteurs pré-calculés du catalogue.
          </Body>
          <Body muted size={13.5}>
            Les photos envoyées pour une recherche ne sont pas conservées sur le serveur ; seuls des journaux anonymes (modèle, durée,
            nombre de résultats) sont enregistrés.
          </Body>
          <Body muted size={12}>Serveur : {getApiUrl()}</Body>
        </View>
      ) : null}

      {user ? <Button label="Se déconnecter" icon={LogOut} variant="danger" onPress={() => setConfirmLogout(true)} /> : null}
      <ConfirmDialog visible={confirmLogout} title="Se déconnecter ?" message="Vos favoris restent enregistrés sur votre compte."
        confirmLabel="Se déconnecter" destructive onCancel={() => setConfirmLogout(false)}
        onConfirm={() => { setConfirmLogout(false); logout(); toast('Vous êtes déconnecté', 'info'); }} />
      <View style={{ alignItems: 'center', gap: 6, marginTop: 4 }}>
        <Vector name="medina_skyline" width={220} height={110} />
        <Ornament width={120} />
        <Text style={styles.version}>Version 1.0 · Fait pour valoriser l’artisanat marocain</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center', gap: 16, borderRadius: radius.lg, padding: 18, ...shadows.md },
  name: { fontFamily: fonts.serif, color: colors.white },
  email: { fontFamily: fonts.sans, fontSize: 13, color: colors.onDark },
  groupTitle: { fontFamily: fonts.sansExtrabold, fontSize: 12, letterSpacing: 1.2, color: colors.muted, textTransform: 'uppercase', marginLeft: 4 },
  menu: { backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', ...shadows.sm },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 68, paddingHorizontal: 14 },
  divider: { borderBottomWidth: 1, borderColor: colors.border },
  iconTile: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  itemLabel: { fontFamily: fonts.sansBold, color: colors.text },
  hint: { fontFamily: fonts.sans, fontSize: 12.5, color: colors.muted },
  pill: { minWidth: 28, paddingHorizontal: 8, height: 24, borderRadius: 12, backgroundColor: colors.terracottaSoft, alignItems: 'center', justifyContent: 'center' },
  pillText: { fontFamily: fonts.sansExtrabold, fontSize: 12, color: colors.terracotta },
  about: { backgroundColor: colors.sandLight, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 8 },
  aboutTitle: { fontFamily: fonts.serif, fontSize: 17, color: colors.text },
  version: { fontFamily: fonts.sans, fontSize: 12, color: colors.muted, textAlign: 'center' },
});
