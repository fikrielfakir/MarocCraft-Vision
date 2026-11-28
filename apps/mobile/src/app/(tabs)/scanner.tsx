import { CameraView, useCameraPermissions } from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { Camera, CircleHelp, ImageIcon, Search, Type, X, Zap, ZapOff } from 'lucide-react-native';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ZelligePattern } from '@/components/Art';
import { prepareImage } from '@/components/imageTools';
import { Sheet } from '@/components/Sheet';
import { pickImage } from '@/components/usePickImage';
import { useSearch } from '@/store/search';
import { colors, fonts, radius } from '@/theme/tokens';

type Mode = 'visual' | 'text';

/** Lens-style scanner: live camera, scan frame, shutter, gallery and a text mode (cahier EF-M07..M11). */
export default function Scanner() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const select = useSearch((s) => s.select);
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const [focused, setFocused] = useState(true);
  const [ready, setReady] = useState(false);
  const [torch, setTorch] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<Mode>('visual');
  const [text, setText] = useState('');
  const [help, setHelp] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Only keep the camera running while this tab is visible (battery + privacy).
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => { setFocused(false); setReady(false); };
  }, []));

  const openLens = (image: Parameters<typeof select>[0]) => {
    if (!image) return;
    select(image);
    router.push('/search/lens');
  };

  const capture = async () => {
    if (!cameraRef.current || busy) return;
    setBusy(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.9 });
      openLens(await prepareImage({ uri: photo.uri, width: photo.width, height: photo.height }));
    } catch {
      setCameraError('La photo n’a pas pu être prise. Essayez la galerie.');
    } finally {
      setBusy(false);
    }
  };

  const fromGallery = async () => {
    setBusy(true);
    try {
      openLens(await pickImage('library'));
    } finally {
      setBusy(false);
    }
  };

  const searchText = () => {
    const q = text.trim();
    if (!q) return;
    router.navigate({ pathname: '/explore', params: { q } });
  };

  const canUseCamera = !!permission?.granted && !cameraError;

  return (
    <View style={styles.root}>
      {/* Viewfinder */}
      {canUseCamera && focused && mode === 'visual' ? (
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch}
          onCameraReady={() => setReady(true)} onMountError={(e) => setCameraError(e.message)} />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.placeholder]}>
          <ZelligePattern opacity={0.12} tile={56} />
        </View>
      )}

      {/* Top bar */}
      <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
        <RoundButton label="Fermer" onPress={() => router.navigate('/home')}><X size={22} color={colors.white} /></RoundButton>
        <Text style={styles.brand}>MarocCraft <Text style={{ color: colors.gold }}>Lens</Text></Text>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {canUseCamera && mode === 'visual' && Platform.OS !== 'web' ? (
            <RoundButton label={torch ? 'Éteindre la lampe' : 'Allumer la lampe'} onPress={() => setTorch((t) => !t)}>
              {torch ? <Zap size={20} color={colors.gold} fill={colors.gold} /> : <ZapOff size={20} color={colors.white} />}
            </RoundButton>
          ) : null}
          <RoundButton label="Conseils" onPress={() => setHelp(true)}><CircleHelp size={20} color={colors.white} /></RoundButton>
        </View>
      </View>

      {/* Centre: scan frame / permission / text mode */}
      <View style={styles.center} pointerEvents="box-none">
        {mode === 'text' ? (
          <View style={styles.textCard}>
            <Text style={styles.textTitle}>Que cherchez-vous ?</Text>
            <View style={styles.textField}>
              <Search size={20} color={colors.muted} />
              <TextInput value={text} onChangeText={setText} autoFocus placeholder="tagine bleu, tapis berbère…"
                placeholderTextColor={colors.muted} style={styles.textInput} returnKeyType="search"
                onSubmitEditing={searchText} accessibilityLabel="Rechercher par texte" />
            </View>
            <Pressable accessibilityRole="button" onPress={searchText} disabled={!text.trim()}
              style={[styles.textGo, !text.trim() && { opacity: 0.5 }]}>
              <Text style={styles.textGoLabel}>Rechercher</Text>
            </Pressable>
          </View>
        ) : !permission ? (
          <ActivityIndicator color={colors.white} />
        ) : !canUseCamera ? (
          <View style={styles.permission}>
            <Camera size={40} color={colors.gold} />
            <Text style={styles.permissionTitle}>{cameraError ? 'Caméra indisponible' : 'Activez la caméra'}</Text>
            <Text style={styles.permissionText}>
              {cameraError ?? 'Visez une création pour trouver des pièces artisanales similaires. Vous pouvez aussi choisir une photo.'}
            </Text>
            {!cameraError && permission.canAskAgain !== false ? (
              <Pressable accessibilityRole="button" onPress={requestPermission} style={styles.permissionButton}>
                <Text style={styles.permissionButtonText}>Autoriser la caméra</Text>
              </Pressable>
            ) : null}
          </View>
        ) : (
          <>
            <ScanFrame />
            <Text style={styles.hint}>{ready ? 'Visez une création artisanale' : 'Ouverture de la caméra…'}</Text>
          </>
        )}
      </View>

      {/* Bottom controls */}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 18 }]}>
        <View style={styles.modes}>
          <ModePill label="Recherche" active={mode === 'visual'} onPress={() => setMode('visual')} icon={<Camera size={15} color={mode === 'visual' ? colors.greenDeep : colors.white} />} />
          <ModePill label="Texte" active={mode === 'text'} onPress={() => setMode('text')} icon={<Type size={15} color={mode === 'text' ? colors.greenDeep : colors.white} />} />
        </View>
        {mode === 'visual' ? (
          <View style={styles.controls}>
            <RoundButton label="Choisir dans la galerie" size={56} onPress={fromGallery}>
              <ImageIcon size={24} color={colors.white} />
            </RoundButton>
            <Pressable accessibilityRole="button" accessibilityLabel="Prendre la photo" onPress={capture}
              disabled={!canUseCamera || !ready || busy}
              style={({ pressed }) => [styles.shutter, (!canUseCamera || !ready) && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.94 }] }]}>
              {busy ? <ActivityIndicator color={colors.green} /> : <View style={styles.shutterInner}><Search size={28} color={colors.white} /></View>}
            </Pressable>
            <View style={{ width: 56 }} />
          </View>
        ) : null}
      </View>

      <Sheet visible={help} title="Pour de meilleurs résultats" onClose={() => setHelp(false)}>
        <View style={{ gap: 10, paddingVertical: 12 }}>
          {['Cadrez un seul objet, en entier.', 'Préférez un arrière-plan simple.', 'Utilisez une lumière naturelle (lampe si besoin).',
            'Après la photo, ajustez le cadre autour de l’objet.', 'Ajoutez un mot (ex. « bleu ») pour affiner.'].map((t) => (
            <Text key={t} style={styles.tip}>✓ {t}</Text>
          ))}
        </View>
      </Sheet>
    </View>
  );
}

function RoundButton({ children, onPress, label, size = 44 }: { children: React.ReactNode; onPress: () => void; label: string; size?: number }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={({ pressed }) => [styles.round, { width: size, height: size, borderRadius: size / 2 }, pressed && { opacity: 0.75 }]}>
      {children}
    </Pressable>
  );
}

function ModePill({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon: React.ReactNode }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress}
      style={[styles.pill, active && styles.pillActive]}>
      {icon}
      <Text style={[styles.pillText, active && { color: colors.greenDeep }]}>{label}</Text>
    </Pressable>
  );
}

/** Four rounded corners, Google-Lens style. */
function ScanFrame() {
  const corner = (pos: object) => <View style={[styles.corner, pos]} />;
  return (
    <View style={styles.frame} accessibilityElementsHidden>
      {corner({ top: 0, left: 0, borderLeftWidth: 4, borderTopWidth: 4, borderTopLeftRadius: 26 })}
      {corner({ top: 0, right: 0, borderRightWidth: 4, borderTopWidth: 4, borderTopRightRadius: 26 })}
      {corner({ bottom: 0, left: 0, borderLeftWidth: 4, borderBottomWidth: 4, borderBottomLeftRadius: 26 })}
      {corner({ bottom: 0, right: 0, borderRightWidth: 4, borderBottomWidth: 4, borderBottomRightRadius: 26 })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.greenDeep },
  placeholder: { backgroundColor: colors.greenDeep },
  top: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, zIndex: 2 },
  brand: { fontFamily: fonts.serif, fontSize: 19, color: colors.white },
  round: { backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, gap: 18 },
  frame: { width: '72%', maxWidth: 340, aspectRatio: 0.9 },
  corner: { position: 'absolute', width: 54, height: 54, borderColor: colors.white },
  hint: { fontFamily: fonts.sansSemibold, fontSize: 15, color: colors.white, backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: 14, paddingVertical: 6, borderRadius: radius.pill, overflow: 'hidden' },
  permission: { alignItems: 'center', gap: 12, maxWidth: 340 },
  permissionTitle: { fontFamily: fonts.serif, fontSize: 24, color: colors.white, textAlign: 'center' },
  permissionText: { fontFamily: fonts.sans, fontSize: 14.5, lineHeight: 21, color: colors.onDark, textAlign: 'center' },
  permissionButton: { marginTop: 6, backgroundColor: colors.gold, borderRadius: radius.pill, paddingHorizontal: 22, minHeight: 48, justifyContent: 'center' },
  permissionButtonText: { fontFamily: fonts.sansBold, fontSize: 15, color: colors.greenDeep },
  textCard: { width: '100%', maxWidth: 420, backgroundColor: colors.white, borderRadius: radius.lg, padding: 18, gap: 12 },
  textTitle: { fontFamily: fonts.serif, fontSize: 22, color: colors.text },
  textField: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.pill,
    paddingHorizontal: 16, minHeight: 52, backgroundColor: colors.ivory },
  textInput: { flex: 1, fontFamily: fonts.sans, fontSize: 16, color: colors.text, minHeight: 44 },
  textGo: { backgroundColor: colors.green, borderRadius: radius.md, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  textGoLabel: { fontFamily: fonts.sansBold, fontSize: 16, color: colors.white },
  bottom: { alignItems: 'center', gap: 18, paddingTop: 12 },
  modes: { flexDirection: 'row', gap: 8, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: radius.pill, padding: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, minHeight: 38, borderRadius: radius.pill },
  pillActive: { backgroundColor: colors.white },
  pillText: { fontFamily: fonts.sansBold, fontSize: 13.5, color: colors.white },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%', maxWidth: 360, paddingHorizontal: 28 },
  shutter: { width: 82, height: 82, borderRadius: 41, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 66, height: 66, borderRadius: 33, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' },
  tip: { fontFamily: fonts.sans, fontSize: 15, color: colors.textSoft },
});
