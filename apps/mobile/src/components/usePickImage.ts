import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking, Platform } from 'react-native';

import type { PickedImage } from '@/api/endpoints';

/** CBIR models only need ~224 px; 1024 px keeps detail for the catalog while making uploads several times lighter. */
const MAX_SIDE = 1024;

async function downscale(asset: ImagePicker.ImagePickerAsset): Promise<PickedImage> {
  const fallback: PickedImage = {
    uri: asset.uri, mimeType: asset.mimeType ?? 'image/jpeg', fileName: asset.fileName ?? 'photo.jpg',
    file: (asset as unknown as { file?: Blob }).file,
  };
  try {
    const longest = Math.max(asset.width || 0, asset.height || 0);
    const context = ImageManipulator.manipulate(asset.uri);
    if (longest > MAX_SIDE) {
      context.resize(asset.width >= asset.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
    }
    const rendered = await context.renderAsync();
    const saved = await rendered.saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
    return { uri: saved.uri, mimeType: 'image/jpeg', fileName: 'photo.jpg', width: saved.width, height: saved.height };
  } catch {
    return fallback; // never block the search because resizing failed
  }
}

function askForSettings(title: string, message: string) {
  if (Platform.OS === 'web') return;
  Alert.alert(title, message, [
    { text: 'Annuler', style: 'cancel' },
    { text: 'Ouvrir les réglages', onPress: () => Linking.openSettings() },
  ]);
}

/**
 * Camera / gallery selection. The system photo picker needs no permission, so the gallery never
 * shows a permission popup; only the camera asks. Returns null when cancelled.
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
  return downscale(result.assets[0]);
}
