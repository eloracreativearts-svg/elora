import { Alert } from 'react-native';
import { launchCamera, launchImageLibrary, Asset, ImagePickerResponse } from 'react-native-image-picker';
import { permissionService } from '../services/permissionService';
import type { PhotoFile } from '../services/directInstallationService';

// Photos are shrunk on the phone so each upload stays small.
const OPTIONS = { mediaType: 'photo' as const, maxWidth: 2000, maxHeight: 2000, quality: 0.8 as const, includeExtra: false, assetRepresentationMode: 'compatible' as const };

const toFile = (a: Asset): PhotoFile | null => {
  if (!a?.uri) return null;
  const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif', 'image/gif': 'gif' };
  const type = a.type || ({ jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', gif: 'image/gif' } as Record<string, string>)[a.fileName?.split('.').pop()?.toLowerCase() || ''] || 'image/jpeg';
  const extension = extensions[type] || 'jpg';
  // Native conversion can change the format while retaining the original name.
  const base = a.fileName?.replace(/\.[a-z0-9]{2,5}$/i, '') || `photo_${Date.now()}`;
  return { uri: a.uri, name: `${base}.${extension}`, type, size: a.fileSize };
};

const selectedPhotos = (response: ImagePickerResponse): PhotoFile[] => {
  if (response.didCancel) return [];
  if (response.errorCode) {
    Alert.alert('Could not select photo', response.errorCode === 'permission' ? 'Allow photo or camera access in Settings and try again.' : response.errorCode === 'camera_unavailable' ? 'Camera is unavailable. Choose a photo from the gallery.' : 'The image picker failed. Please try again.');
    return [];
  }
  const files = (response.assets || []).map(toFile).filter((file): file is PhotoFile => !!file);
  if (!files.length) Alert.alert('Could not read photo', 'Choose another image and try again.');
  return files;
};

/** Ask "Camera or Gallery", then return one photo (or null if cancelled). */
export const pickOnePhoto = (title = 'Add photo'): Promise<PhotoFile | null> =>
  new Promise((resolve) => {
    const choose = async (camera: boolean) => {
      try {
        if (camera && !(await permissionService.requestCameraPermission())) {
          Alert.alert('Camera access needed', 'Allow camera access in Settings, or choose a photo from the gallery.');
          return resolve(null);
        }
        // The system gallery picker requires no broad storage permission.
        const response = camera
          ? await launchCamera({ ...OPTIONS, saveToPhotos: false })
          : await launchImageLibrary({ ...OPTIONS, selectionLimit: 1 });
        resolve(selectedPhotos(response)[0] || null);
      } catch {
        Alert.alert('Could not select photo', 'Please try again.');
        resolve(null);
      }
    };
    Alert.alert(title, undefined, [
      { text: 'Camera', onPress: () => choose(true) },
      { text: 'Gallery', onPress: () => choose(false) },
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
    ], { cancelable: true, onDismiss: () => resolve(null) });
  });

/** Several photos from the gallery at once (used to auto-match by file name). */
export const pickManyPhotos = async (): Promise<PhotoFile[]> => {
  try {
    return selectedPhotos(await launchImageLibrary({ ...OPTIONS, selectionLimit: 0 }));
  } catch {
    Alert.alert('Could not select photos', 'Please try again.');
    return [];
  }
};
