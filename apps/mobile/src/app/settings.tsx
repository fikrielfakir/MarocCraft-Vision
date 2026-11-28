import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RotateCcw, Save, Server, Wifi, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { DEFAULT_API_URL, getApiUrl, normalizeApiUrl } from '@/api/client';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Body, Button } from '@/components/ui';
import { useAuth } from '@/store/auth';
import { usePrefs } from '@/store/prefs';
import { colors, fonts, radius, shadows } from '@/theme/tokens';

type Health = { ok: boolean; message: string; details?: string };

/** GET {url}/health/ with a short timeout; never throws. */
async function checkServer(url: string): Promise<Health> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${normalizeApiUrl(url)}/health/`, { signal: controller.signal });
    const body = await res.json();
    if (!res.ok) return { ok: false, message: `Le serveur répond mais signale un problème (${res.status}).` };
    const cbir = body.cbir ?? {};
    return {
      ok: true,
      message: 'Connexion réussie',
      details: `Modèle ${cbir.default_model ?? '?'} · ${cbir.indexed_products ?? 0} produit(s) indexé(s) · base ${body.database?.vendor ?? '?'}`,
    };
  } catch (e) {
    const aborted = (e as Error)?.name === 'AbortError';
    return { ok: false, message: aborted ? 'Le serveur ne répond pas (délai dépassé).' : 'Serveur injoignable à cette adresse.' };
  } finally {
    clearTimeout(timer);
  }
}

/** Profil > Serveur (cahier EF-M22): change the API address without rebuilding the app. */
export default function ServerSettings() {
  const { apiUrl, setServerUrl } = usePrefs();
  const logout = useAuth((s) => s.logout);
  const user = useAuth((s) => s.user);
  const queryClient = useQueryClient();
  const [value, setValue] = useState(apiUrl ?? getApiUrl());
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<Health | null>(null);

  const test = async () => {
    setTesting(true);
    setResult(await checkServer(value));
    setTesting(false);
  };

  const apply = async (url: string | null) => {
    const next = url ? normalizeApiUrl(url) : null;
    if (next === (apiUrl ? normalizeApiUrl(apiUrl) : null)) return;
    // Tokens belong to the previous server: sign out and drop cached data.
    if (user) await logout();
    await setServerUrl(next);
    queryClient.clear();
    setValue(next ?? DEFAULT_API_URL);
    setResult(null);
    toast(next ? 'Adresse du serveur enregistrée' : 'Adresse par défaut rétablie', 'success');
  };

  const save = async () => {
    setTesting(true);
    const health = await checkServer(value);
    setTesting(false);
    setResult(health);
    if (health.ok) await apply(value);
  };

  return (
    <Screen title="Serveur" subtitle="Adresse de l’API MarocCraft Vision utilisée par l’application."
      footer={<Button label="Tester et enregistrer" icon={Save} onPress={save} loading={testing} />}>
      <View style={styles.card}>
        <View style={styles.row}>
          <Server size={20} color={colors.green} />
          <Text style={styles.label}>Adresse actuelle</Text>
        </View>
        <Text selectable style={styles.mono}>{getApiUrl()}</Text>
        <Text style={styles.hint}>{apiUrl ? 'Définie sur cet appareil' : 'Valeur par défaut de cette version'}</Text>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={styles.label}>Nouvelle adresse</Text>
        <TextInput value={value} onChangeText={(t) => { setValue(t); setResult(null); }} autoCapitalize="none"
          autoCorrect={false} keyboardType="url" placeholder="https://api.exemple.ma ou 192.168.1.20:8000"
          placeholderTextColor={colors.muted} style={styles.input} accessibilityLabel="Adresse du serveur"
          returnKeyType="done" onSubmitEditing={save} />
        <Text style={styles.hint}>« /api/v1 » est ajouté automatiquement. Sur un téléphone, utilisez l’adresse IP du PC, pas localhost.</Text>
      </View>

      <Button label="Tester la connexion" icon={Wifi} variant="secondary" onPress={test} loading={testing} />

      {result ? (
        <View style={[styles.result, { backgroundColor: result.ok ? colors.greenSoft : colors.dangerSoft }]} accessibilityLiveRegion="polite">
          {result.ok ? <CheckCircle2 size={22} color={colors.green} /> : <XCircle size={22} color={colors.danger} />}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.resultTitle, { color: result.ok ? colors.green : colors.danger }]}>{result.message}</Text>
            {result.details ? <Body muted size={12.5}>{result.details}</Body> : null}
          </View>
        </View>
      ) : null}

      {apiUrl ? (
        <Button label="Rétablir l’adresse par défaut" icon={RotateCcw} variant="ghost" onPress={() => apply(null)} />
      ) : null}
      <Body muted size={12.5}>Par défaut : {DEFAULT_API_URL}</Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radius.card, borderWidth: 1, borderColor: colors.border, padding: 16, gap: 6, ...shadows.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontFamily: fonts.sansBold, fontSize: 14.5, color: colors.text },
  mono: { fontFamily: fonts.sansMedium, fontSize: 14, color: colors.greenDark },
  hint: { fontFamily: fonts.sans, fontSize: 12.5, color: colors.muted },
  input: { minHeight: 54, backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 16, fontFamily: fonts.sans, fontSize: 15, color: colors.text },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.md, padding: 14 },
  resultTitle: { fontFamily: fonts.sansBold, fontSize: 14.5 },
});
