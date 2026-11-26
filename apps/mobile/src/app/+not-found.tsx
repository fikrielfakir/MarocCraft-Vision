import { useRouter } from 'expo-router';

import { Screen } from '@/components/Screen';
import { EmptyState } from '@/components/ui';

export default function NotFound() {
  const router = useRouter();
  return (
    <Screen title="Page introuvable">
      <EmptyState vector="not_found" title="Cette page n’existe pas" text="Le lien est peut-être incomplet ou la page a été déplacée."
        action="Retour à l’accueil" onAction={() => router.replace('/home')} />
    </Screen>
  );
}
