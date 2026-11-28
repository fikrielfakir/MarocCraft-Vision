import { useQuery } from '@tanstack/react-query';
import { Check, X } from 'lucide-react-native';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Api } from '@/api/endpoints';
import type { SearchFilters } from '@/api/types';
import { colors, fonts, radius } from '@/theme/tokens';

import { CategoryIcon } from './Art';
import { Button, IconButton } from './ui';

const PRICE_STEPS = ['300', '600', '1000', '2000'];

/** Bottom sheet: category (multi), max price, availability, type, brand/atelier, region (cahier EF-M18).
 * Counts come from /products/facets/. */
export function FilterSheet({ visible, value, onClose, onApply }: {
  visible: boolean; value: SearchFilters; onClose: () => void; onApply: (f: SearchFilters) => void;
}) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<SearchFilters>(value);
  // Reset the draft each time the sheet opens (derived state, no effect).
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setDraft(value);
  }

  const categories = useQuery({ queryKey: ['categories'], queryFn: Api.categories });
  const facets = useQuery({ queryKey: ['facets', draft], queryFn: () => Api.facets({ ...draft }), enabled: visible });
  const regionFacets = useQuery({
    queryKey: ['facets-regions', draft.category, draft.price_max],
    queryFn: () => Api.facets({ category: draft.category, price_max: draft.price_max }), enabled: visible,
  });

  const selectedCats = (draft.category ?? '').split(',').filter(Boolean);
  const toggleCat = (slug: string) => {
    const next = selectedCats.includes(slug) ? selectedCats.filter((s) => s !== slug) : [...selectedCats, slug];
    setDraft({ ...draft, category: next.join(',') || undefined });
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Fermer les filtres" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }]}>
        <View style={styles.handle} />
        <View style={styles.header}>
          <Text style={styles.title}>Filtres</Text>
          <IconButton icon={X} label="Fermer" onPress={onClose} style={{ backgroundColor: 'transparent', borderColor: 'transparent' }} />
        </View>
        <ScrollView contentContainerStyle={{ gap: 12 }}>
          <Text style={styles.section}>Catégorie</Text>
          {(categories.data ?? []).map((c) => {
            const on = selectedCats.includes(c.slug);
            return (
              <Pressable key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggleCat(c.slug)}
                style={[styles.row, on && { backgroundColor: colors.greenSoft }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <CategoryIcon icon={c.icon} size={28} />
                  <Text style={styles.rowText}>{c.name}</Text>
                </View>
                <View style={[styles.box, on && { backgroundColor: colors.green, borderColor: colors.green }]}>
                  {on ? <Check size={14} color={colors.white} /> : null}
                </View>
              </Pressable>
            );
          })}

          <Text style={styles.section}>Prix maximum</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {[undefined, ...PRICE_STEPS].map((p) => {
              const on = draft.price_max === p;
              return (
                <Pressable key={p ?? 'all'} accessibilityRole="radio" accessibilityState={{ selected: on }}
                  onPress={() => setDraft({ ...draft, price_max: p })} style={[styles.pill, on && styles.pillOn]}>
                  <Text style={[styles.pillText, on && { color: colors.white }]}>{p ? `≤ ${p} MAD` : 'Tous'}</Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable accessibilityRole="switch" accessibilityState={{ checked: draft.in_stock === 'true' }}
            onPress={() => setDraft({ ...draft, in_stock: draft.in_stock === 'true' ? undefined : 'true' })}
            style={[styles.row, draft.in_stock === 'true' && { backgroundColor: colors.greenSoft }]}>
            <Text style={styles.rowText}>Disponible uniquement (en stock)</Text>
            <View style={[styles.box, draft.in_stock === 'true' && { backgroundColor: colors.green, borderColor: colors.green }]}>
              {draft.in_stock === 'true' ? <Check size={14} color={colors.white} /> : null}
            </View>
          </Pressable>

          {(regionFacets.data?.subcategories ?? []).length ? (
            <>
              <Text style={styles.section}>Type</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[{ subcategory: '', count: 0 }, ...(regionFacets.data?.subcategories ?? [])].map((t) => {
                  const on = (draft.subcategory ?? '') === t.subcategory;
                  return (
                    <Pressable key={t.subcategory || 'all'} accessibilityRole="radio" accessibilityState={{ selected: on }}
                      onPress={() => setDraft({ ...draft, subcategory: t.subcategory || undefined })} style={[styles.pill, on && styles.pillOn]}>
                      <Text style={[styles.pillText, on && { color: colors.white }]}>
                        {t.subcategory ? `${t.subcategory.charAt(0).toUpperCase()}${t.subcategory.slice(1)} (${t.count})` : 'Tous'}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}

          {(regionFacets.data?.brands ?? []).length ? (
            <>
              <Text style={styles.section}>Marque / atelier</Text>
              {[{ brand: '', count: 0 }, ...(regionFacets.data?.brands ?? [])].map((x) => {
                const on = (draft.brand ?? '') === x.brand;
                return (
                  <Pressable key={x.brand || 'all'} accessibilityRole="radio" accessibilityState={{ selected: on }}
                    onPress={() => setDraft({ ...draft, brand: x.brand || undefined })} style={styles.row}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1 }}>
                      <View style={[styles.radio, on && { borderColor: colors.green }]}>{on ? <View style={styles.radioDot} /> : null}</View>
                      <Text numberOfLines={1} style={[styles.rowText, { flexShrink: 1 }]}>{x.brand || 'Toutes les marques'}</Text>
                    </View>
                    {x.brand ? <Text style={styles.count}>{x.count}</Text> : null}
                  </Pressable>
                );
              })}
            </>
          ) : null}

          <Text style={styles.section}>Région</Text>
          {[{ region: '', count: 0 }, ...(regionFacets.data?.regions ?? [])].map((r) => {
            const on = (draft.region ?? '') === r.region;
            return (
              <Pressable key={r.region || 'all'} accessibilityRole="radio" accessibilityState={{ selected: on }}
                onPress={() => setDraft({ ...draft, region: r.region || undefined })} style={styles.row}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={[styles.radio, on && { borderColor: colors.green }]}>{on ? <View style={styles.radioDot} /> : null}</View>
                  <Text style={styles.rowText}>{r.region || 'Toutes les régions'}</Text>
                </View>
                {r.region ? <Text style={styles.count}>{r.count}</Text> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 12 }}>
          <Button label="Réinitialiser" variant="secondary" style={{ flex: 1 }} onPress={() => setDraft({})} />
          <Button label={`Appliquer${facets.data ? ` (${facets.data.count})` : ''}`} style={{ flex: 1 }}
            onPress={() => onApply(draft)} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.overlay },
  sheet: { maxHeight: '82%', backgroundColor: colors.ivory, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet,
    paddingHorizontal: 20, paddingTop: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  handle: { alignSelf: 'center', width: 48, height: 5, borderRadius: 3, backgroundColor: colors.border, marginBottom: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: colors.border, paddingBottom: 8 },
  title: { fontFamily: fonts.serif, fontSize: 24, color: colors.text },
  section: { fontFamily: fonts.sansExtrabold, fontSize: 16, color: colors.text, marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48, paddingHorizontal: 10,
    borderRadius: radius.sm, borderBottomWidth: 1, borderColor: colors.border },
  rowText: { fontFamily: fonts.sans, fontSize: 15, color: colors.text },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.green },
  count: { fontFamily: fonts.sans, fontSize: 13, color: colors.muted },
  pill: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border,
    backgroundColor: colors.white, justifyContent: 'center' },
  pillOn: { backgroundColor: colors.green, borderColor: colors.green },
  pillText: { fontFamily: fonts.sansSemibold, fontSize: 14, color: colors.text },
});
