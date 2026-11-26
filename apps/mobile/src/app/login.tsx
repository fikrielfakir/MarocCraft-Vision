import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';

import { errorMessage } from '@/api/client';
import { Api } from '@/api/endpoints';
import { Vector } from '@/components/Art';
import { FormInput, InputRef } from '@/components/FormInput';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Body, Button, Chip, IconButton } from '@/components/ui';
import { useAuth } from '@/store/auth';
import { colors, fonts, radius } from '@/theme/tokens';

const schema = z.object({
  display_name: z.string().max(120).optional(),
  email: z.string().trim().email('Adresse e-mail invalide'),
  password: z.string().min(8, '8 caractères minimum'),
});
type FormValues = z.infer<typeof schema>;

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [serverError, setServerError] = useState<string | null>(null);
  const setSession = useAuth((s) => s.setSession);
  const emailRef = useRef<InputRef>(null);
  const passwordRef = useRef<InputRef>(null);
  const { control, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema), defaultValues: { email: '', password: '', display_name: '' },
  });

  const close = () => (router.canGoBack() ? router.back() : router.replace('/profile'));

  const submit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const res = mode === 'login'
        ? await Api.login(values.email, values.password)
        : await Api.register(values.email, values.password, values.display_name ?? '');
      await setSession(res);
      toast(mode === 'login' ? `Bienvenue ${res.user.display_name || ''}`.trim() : 'Compte créé', 'success');
      close();
    } catch (e) {
      setServerError(errorMessage(e));
    }
  });

  return (
    <Screen back={false} title={mode === 'login' ? 'Connexion' : 'Créer un compte'}
      right={<IconButton icon={X} label="Fermer" onPress={close} />}
      footer={<Button label={mode === 'login' ? 'Se connecter' : 'Créer mon compte'} onPress={submit} loading={isSubmitting} />}>
      <View style={styles.intro}>
        <Vector name="login_arch" size={150} />
        <Body muted style={{ textAlign: 'center' }}>La recherche visuelle reste accessible sans compte.</Body>
      </View>
      <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'center' }}>
        <Chip label="Se connecter" active={mode === 'login'} onPress={() => setMode('login')} />
        <Chip label="S’inscrire" active={mode === 'register'} onPress={() => setMode('register')} />
      </View>
      {mode === 'register' ? (
        <FormInput control={control} name="display_name" label="Nom affiché" error={errors.display_name?.message}
          placeholder="Salma Benani" autoComplete="name" returnKeyType="next" submitBehavior="submit"
          onSubmitEditing={() => emailRef.current?.focus()} />
      ) : null}
      <FormInput ref={emailRef} control={control} name="email" label="Adresse e-mail" error={errors.email?.message}
        placeholder="vous@exemple.ma" keyboardType="email-address" autoCapitalize="none" autoComplete="email"
        textContentType="emailAddress" returnKeyType="next" submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()} />
      <FormInput ref={passwordRef} control={control} name="password" label="Mot de passe" error={errors.password?.message}
        secureTextEntry autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        textContentType={mode === 'login' ? 'password' : 'newPassword'} returnKeyType="done" onSubmitEditing={() => submit()} />
      {serverError ? <View style={styles.alert}><Text style={styles.alertText}>{serverError}</Text></View> : null}
      <Body muted size={12.5} style={{ textAlign: 'center' }}>Vos jetons de session sont conservés dans le stockage sécurisé de l’appareil.</Body>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { alignItems: 'center', gap: 10 },
  lock: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.greenSoft, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.sansBold, fontSize: 14.5, color: colors.text },
  input: { minHeight: 54, backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 16, fontFamily: fonts.sans, fontSize: 16, color: colors.text },
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.danger },
  alert: { backgroundColor: colors.dangerSoft, borderRadius: radius.sm, padding: 12 },
  alertText: { fontFamily: fonts.sansSemibold, fontSize: 13.5, color: colors.danger },
});
