import { Alert } from 'react-native';
import { launchCamera, launchImageLibrary, Asset } from 'react-native-image-picker';
import { permissionService } from '../services/permissionService';
import type { PhotoFile } from '../services/directInstallationService';

// Photos are shrunk on the phone so each upload stays small.
const OPTIONS = { mediaType: 'photo' as const, maxWidth: 2000, maxHeight: 2000, quality: 0.8 as const, includeExtra: false };

const toFile = (a: Asset): PhotoFile | null =>
  a?.uri ? { uri: a.uri, name: a.fileName || `photo_${Date.now()}.jpg`, type: a.type || 'image/jpeg' } : null;

/** Ask "Camera or Gallery", then return one photo (or null if cancelled). */
export const pickOnePhoto = (title = 'Add photo'): Promise<PhotoFile | null> =>
  new Promise((resolve) => {
    const fromCamera = async () => {
      if (!(await permissionService.requestCameraPermission())) return resolve(null);
      launchCamera({ ...OPTIONS, saveToPhotos: false }, (r) => resolve(r.didCancel || r.errorCode ? null : toFile(r.assets?.[0] as Asset)));
    };
    const fromGallery = async () => {
      if (!(await permissionService.requestGalleryPermission())) return resolve(null);
      launchImageLibrary({ ...OPTIONS, selectionLimit: 1 }, (r) => resolve(r.didCancel || r.errorCode ? null : toFile(r.assets?.[0] as Asset)));
    };
    Alert.alert(title, undefined, [
      { text: 'Camera', onPress: fromCamera },
      { text: 'Gallery', onPress: fromGallery },
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(null) },
    ]);
  });

/** Several photos from the gallery at once (used to auto-match by file name). */
export const pickManyPhotos = async (): Promise<PhotoFile[]> => {
  if (!(await permissionService.requestGalleryPermission())) return [];
  return new Promise((resolve) =>
    launchImageLibrary({ ...OPTIONS, selectionLimit: 0 }, (r) =>
      resolve(r.didCancel || r.errorCode ? [] : (r.assets || []).map((a) => toFile(a)).filter(Boolean) as PhotoFile[])
    )
  );
};
