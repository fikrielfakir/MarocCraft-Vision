import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { Check, Plus, X } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';

import { errorMessage } from '@/api/client';
import { Api, PickedImage } from '@/api/endpoints';
import { CategoryIcon, Vector } from '@/components/Art';
import { FormInput, InputRef } from '@/components/FormInput';
import { Screen } from '@/components/Screen';
import { toast } from '@/components/Toast';
import { Body, Button, Chip, ErrorState, Loading } from '@/components/ui';
import { pickImage } from '@/components/usePickImage';
import { useAuth } from '@/store/auth';
import { colors, fonts, radius } from '@/theme/tokens';

const schema = z.object({
  name: z.string().trim().min(3, 'Nom trop court').max(160),
  category_id: z.number({ message: 'Choisissez une catégorie' }),
  price_mad: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Prix invalide'),
  region: z.string().optional(),
  artisan_id: z.number().nullable().optional(),
  description: z.string().max(2000).optional(),
  materials: z.string().max(160).optional(),
});
type FormValues = z.infer<typeof schema>;
const MAX_IMAGES = 5;

export default function NewProduct() {
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const options = useQuery({ queryKey: ['form-options'], queryFn: Api.formOptions });
  const [images, setImages] = useState<PickedImage[]>([]);
  // Retry safety: once the product exists, a retry only uploads the images that are still missing.
  const [createdId, setCreatedId] = useState<number | null>(null);
  const [uploaded, setUploaded] = useState<string[]>([]);
  const priceRef = useRef<InputRef>(null);
  const materialsRef = useRef<InputRef>(null);
  const descriptionRef = useRef<InputRef>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { control, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', price_mad: '', region: '', description: '', materials: '', artisan_id: null },
  });

  const addImage = async () => {
    const picked = await pickImage('library');
    if (picked) setImages((list) => [...list, picked].slice(0, MAX_IMAGES));
  };

  const submit = handleSubmit(async (values) => {
    setError(null);
    try {
      let productId = createdId;
      if (productId === null) {
        setStatus('Création du produit…');
        productId = (await Api.createProduct({ ...values, region: values.region || '' })).id;
        setCreatedId(productId);
      }
      const done = [...uploaded];
      for (let i = 0; i < images.length; i += 1) {
        if (done.includes(images[i].uri)) continue;
        setStatus(`Envoi et indexation de l’image ${i + 1}/${images.length}…`);
        await Api.uploadProductImage(productId, images[i], i === 0 && done.length === 0);
        done.push(images[i].uri);
        setUploaded([...done]);
      }
      qc.invalidateQueries({ queryKey: ['admin-products'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast(`« ${values.name} » enregistré${images.length ? ' et indexé' : ''}`, 'success');
      setStatus(null);
      setCreatedId(null);
      setUploaded([]);
      reset();
      setImages([]);
    } catch (e) {
      setStatus(null);
      setError(errorMessage(e));
    }
  });

  return (
    <Screen title="Nouveau produit" subtitle="Ajoutez une création à votre catalogue."
      footer={<Button label={createdId !== null ? 'Réessayer l’envoi des images' : 'Enregistrer le produit'} icon={Check}
        onPress={submit} loading={isSubmitting} />}>
      <View style={styles.drop}>
        {images.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {images.map((img, i) => (
              <View key={img.uri} style={styles.preview}>
                <Image source={{ uri: img.uri }} style={StyleSheet.absoluteFill} contentFit="cover" />
                <Pressable accessibilityRole="button" accessibilityLabel="Retirer l’image" onPress={() => setImages((l) => l.filter((_, j) => j !== i))}
                  style={styles.remove}><X size={14} color={colors.white} /></Pressable>
              </View>
            ))}
          </View>
        ) : (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Vector name="upload_product" size={96} />
            <Text style={styles.dropTitle}>Ajouter des images</Text>
            <Body muted style={{ fontSize: 13 }}>Jusqu’à {MAX_IMAGES} photos · JPG / PNG / WebP</Body>
          </View>
        )}
        {images.length < MAX_IMAGES ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Ajouter une image" onPress={addImage} style={styles.plus}>
            <Plus size={26} color={colors.white} />
          </Pressable>
        ) : null}
      </View>

      {options.isLoading ? <Loading /> : options.isError ? <ErrorState message={errorMessage(options.error)} onRetry={options.refetch} /> : (
        <>
          <FormInput control={control} name="name" label="Nom du produit" required error={errors.name?.message}
            editable={createdId === null} placeholder="Tagine en céramique bleue" returnKeyType="next" submitBehavior="submit"
            onSubmitEditing={() => priceRef.current?.focus()} />
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Catégorie <Text style={{ color: colors.terracotta }}>*</Text></Text>
            <Controller control={control} name="category_id" render={({ field: { value, onChange } }) => (
              <View style={styles.chips}>
                {options.data!.categories.map((c) => <Chip key={c.id} label={c.name} active={value === c.id} leading={<CategoryIcon icon={c.slug} size={20} />} onPress={() => onChange(c.id)} />)}
              </View>
            )} />
            {errors.category_id ? <Text style={styles.error}>{errors.category_id.message}</Text> : null}
          </View>
          <FormInput ref={priceRef} control={control} name="price_mad" label="Prix (MAD)" required error={errors.price_mad?.message}
            editable={createdId === null} placeholder="320" keyboardType="decimal-pad" returnKeyType="next" submitBehavior="submit"
            onSubmitEditing={() => materialsRef.current?.focus()} />
          <View style={{ gap: 6 }}>
            <Text style={styles.label}>Région</Text>
            <Controller control={control} name="region" render={({ field: { value, onChange } }) => (
              <View style={styles.chips}>
                {options.data!.regions.map((r) => <Chip key={r} label={r} active={value === r} onPress={() => onChange(value === r ? '' : r)} />)}
              </View>
            )} />
          </View>
          {user?.role === 'admin' && options.data!.artisans.length ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Artisan</Text>
              <Controller control={control} name="artisan_id" render={({ field: { value, onChange } }) => (
                <View style={styles.chips}>
                  {options.data!.artisans.map((a) => <Chip key={a.id} label={a.name} active={value === a.id} onPress={() => onChange(value === a.id ? null : a.id)} />)}
                </View>
              )} />
            </View>
          ) : null}
          <FormInput ref={materialsRef} control={control} name="materials" label="Matériaux" error={errors.materials?.message}
            editable={createdId === null} placeholder="Céramique émaillée" returnKeyType="next" submitBehavior="submit"
            onSubmitEditing={() => descriptionRef.current?.focus()} />
          <FormInput ref={descriptionRef} control={control} name="description" label="Description" multiline
            error={errors.description?.message} editable={createdId === null}
            placeholder="Décrivez les matériaux, les motifs et l’histoire de votre création…" />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {status ? <Body style={{ color: colors.green }}>{status}</Body> : null}
          {user?.role === 'artisan' ? (
            <Body muted style={{ fontSize: 13, textAlign: 'center' }}>Vos produits sont publiés après validation par un administrateur.</Body>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  drop: { minHeight: 170, borderRadius: radius.lg, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.gold,
    backgroundColor: colors.sandLight, alignItems: 'center', justifyContent: 'center', padding: 16 },
  dropTitle: { fontFamily: fonts.sansExtrabold, fontSize: 18, color: colors.green },
  plus: { position: 'absolute', right: 14, bottom: 14, width: 52, height: 52, borderRadius: 26, backgroundColor: colors.green,
    alignItems: 'center', justifyContent: 'center' },
  preview: { width: 84, height: 84, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.sand },
  remove: { position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.overlay,
    alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fonts.sansExtrabold, fontSize: 15, color: colors.text },
  input: { minHeight: 54, backgroundColor: colors.white, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 16, fontFamily: fonts.sans, fontSize: 16, color: colors.text, textAlignVertical: 'top' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  error: { fontFamily: fonts.sans, fontSize: 13, color: colors.danger },
});
