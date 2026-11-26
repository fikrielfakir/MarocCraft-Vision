import { Redirect } from 'expo-router';

import { usePrefs } from '@/store/prefs';

/** Entry: the native splash covers loading; then onboarding (first launch) or home. */
export default function Index() {
  const onboardingDone = usePrefs((s) => s.onboardingDone);
  return <Redirect href={onboardingDone ? '/home' : '/onboarding'} />;
}
