import { Alert } from 'react-native';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { permissionService } from '../src/services/permissionService';
import { pickManyPhotos, pickOnePhoto } from '../src/utils/pickPhoto';

jest.mock('react-native-image-picker', () => ({ launchCamera: jest.fn(), launchImageLibrary: jest.fn() }));
jest.mock('../src/services/permissionService', () => ({ permissionService: { requestCameraPermission: jest.fn(), requestGalleryPermission: jest.fn() } }));
const asset = { uri: 'file:///image.jpg', fileName: 'D1_1.heic', type: 'image/jpeg', fileSize: 200 };
let alert: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  (permissionService.requestCameraPermission as jest.Mock).mockResolvedValue(true);
  (launchImageLibrary as jest.Mock).mockResolvedValue({ assets: [asset] });
  (launchCamera as jest.Mock).mockResolvedValue({ assets: [asset] });
});
afterEach(() => alert.mockRestore());

test('gallery works without requesting broad storage permission and uses the converted format', async () => {
  const files = await pickManyPhotos();
  expect(permissionService.requestGalleryPermission).not.toHaveBeenCalled();
  expect(files[0]).toEqual({ uri: asset.uri, name: 'D1_1.jpg', type: 'image/jpeg', size: 200 });
});
test('cancelled selection is silent', async () => {
  (launchImageLibrary as jest.Mock).mockResolvedValue({ didCancel: true });
  expect(await pickManyPhotos()).toEqual([]);
  expect(alert).not.toHaveBeenCalled();
});
test('native errors are shown to the user', async () => {
  (launchImageLibrary as jest.Mock).mockResolvedValue({ errorCode: 'permission' });
  expect(await pickManyPhotos()).toEqual([]);
  expect(alert).toHaveBeenCalledWith('Could not select photo', expect.stringContaining('Settings'));
});
test('native exceptions are handled', async () => {
  (launchImageLibrary as jest.Mock).mockRejectedValue(new Error('Native failure'));
  expect(await pickManyPhotos()).toEqual([]);
  expect(alert).toHaveBeenCalled();
});
test('camera selection returns a photo after permission is granted', async () => {
  const result = pickOnePhoto();
  await alert.mock.calls[0][2].find((b: any) => b.text === 'Camera').onPress();
  expect((await result)?.uri).toBe(asset.uri);
  expect(permissionService.requestCameraPermission).toHaveBeenCalled();
});
test('dismissal resolves instead of leaving the picker pending', async () => {
  const result = pickOnePhoto();
  alert.mock.calls[0][3].onDismiss();
  expect(await result).toBeNull();
});
