import { Check, X } from 'lucide-react-native';
import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, fonts, radius } from '@/theme/tokens';

import { Button, IconButton } from './ui';

/** Bottom sheet shell (backdrop, handle, title, close). */
export function Sheet({ visible, title, onClose, children }: {
  visible: boolean; title: string; onClose: () => void; children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <IconButton icon={X} label="Fermer" variant="ghost" onPress={onClose} />
        </View>
        {children}
      </View>
    </Modal>
  );
}

/** Single-choice list in a sheet (sorting, etc.): every option is visible at once. */
export function OptionSheet<T extends string>({ visible, title, options, value, onSelect, onClose }: {
  visible: boolean; title: string; options: { value: T; label: string }[]; value: T;
  onSelect: (v: T) => void; onClose: () => void;
}) {
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <View style={{ gap: 4, paddingTop: 8 }}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="radio" accessibilityState={{ selected: on }}
              onPress={() => { onSelect(o.value); onClose(); }}
              style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && { opacity: 0.8 }]}>
              <Text style={[styles.optionText, on && { color: colors.green, fontFamily: fonts.sansBold }]}>{o.label}</Text>
              {on ? <Check size={20} color={colors.green} /> : null}
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

/** Confirmation dialog that works identically on iOS, Android and web (Alert buttons are a no-op on web). */
export function ConfirmDialog({ visible, title, message, confirmLabel, onConfirm, onCancel, destructive }: {
  visible: boolean; title: string; message?: string; confirmLabel: string; onConfirm: () => void; onCancel: () => void;
  destructive?: boolean;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={styles.center}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel="Annuler" />
        <View accessibilityRole="alert" style={styles.dialog}>
          <Text style={styles.dialogTitle}>{title}</Text>
          {message ? <Text style={styles.dialogText}>{message}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
            <Button label="Annuler" variant="secondary" size="md" style={{ flex: 1 }} onPress={onCancel} />
            <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} size="md" style={{ flex: 1 }} onPress={onConfirm} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: { maxHeight: '85%', backgroundColor: colors.ivory, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    paddingHorizontal: 20, paddingTop: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  handle: { alignSelf: 'center', width: 44, height: 5, borderRadius: 3, backgroundColor: colors.borderStrong, marginBottom: 6 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: colors.border, paddingBottom: 6 },
  title: { fontFamily: fonts.serif, fontSize: 22, color: colors.text },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingHorizontal: 14, borderRadius: radius.sm },
  optionOn: { backgroundColor: colors.greenSoft },
  optionText: { fontFamily: fonts.sansMedium, fontSize: 15.5, color: colors.text },
  center: { flex: 1, backgroundColor: colors.overlay, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 400, backgroundColor: colors.white, borderRadius: radius.lg, padding: 22, gap: 8 },
  dialogTitle: { fontFamily: fonts.serif, fontSize: 21, color: colors.text },
  dialogText: { fontFamily: fonts.sans, fontSize: 14.5, lineHeight: 21, color: colors.textSoft },
});
