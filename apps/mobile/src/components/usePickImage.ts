import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking, Platform } from 'react-native';

import type { PickedImage } from '@/api/endpoints';

import { prepareImage } from './imageTools';

function askForSettings(title: string, message: string) {
  if (Platform.OS === 'web') return;
  Alert.alert(title, message, [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Ouvrir les réglages', onPress: () => Linking.openSettings() },
  ]);
}

/**
 * Camera / gallery selection. The system photo picker needs no permission, so the gallery never
 * shows a permission popup; only the camera asks. Cropping happens afterwards in the Lens screen
 * (adjustable selection box), so the picker opens without its own editor. Returns null when cancelled.
 */
export async function pickImage(source: 'camera' | 'library'): Promise<PickedImage | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: false };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera' && Platform.OS !== 'web') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      askForSettings('Appareil photo', 'Autorisez l’accès à l’appareil photo pour photographier une création.');
      return null;
    }
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  return prepareImage({ uri: asset.uri, width: asset.width, height: asset.height, mimeType: asset.mimeType,
    fileName: asset.fileName, file: (asset as unknown as { file?: Blob }).file });
}

export { askForSettings };
