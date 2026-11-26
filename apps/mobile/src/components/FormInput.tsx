import React from 'react';
import { Control, Controller, FieldPath, FieldValues } from 'react-hook-form';
import { StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';

import { colors, fonts, radius } from '@/theme/tokens';

export type InputRef = React.ComponentRef<typeof TextInput>;

/** Labelled text field bound to React Hook Form, with error message and accessible label. */
export function FormInput<T extends FieldValues>({ control, name, label, required, error, ref, ...input }: {
  control: Control<T>; name: FieldPath<T>; label: string; required?: boolean; error?: string;
  ref?: React.Ref<InputRef>;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'onBlur'>) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={styles.label}>{label}{required ? <Text style={{ color: colors.terracotta }}> *</Text> : null}</Text>
      <Controller control={control} name={name} render={({ field: { value, onChange, onBlur } }) => (
        <TextInput ref={ref} value={value ?? ''} onChangeText={onChange} onBlur={onBlur} placeholderTextColor={colors.muted}
          accessibilityLabel={label} maxFontSizeMultiplier={1.4}
          {...input}
          style={[styles.input, input.multiline && styles.multiline, error ? { borderColor: colors.danger } : null, input.style]} />
      )} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.sansBold, fontSize: 14.5, color: colors.text },
  input: { minHeight: 54, backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 16, fontFamily: fonts.sans, fontSize: 16, color: colors.text },
  multiline: { minHeight: 110, paddingTop: 14, textAlignVertical: 'top' },
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.danger },
});
