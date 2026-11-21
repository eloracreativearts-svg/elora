import api from '../src/lib/api';
import { directInstallationService as service, photoUploadError } from '../src/services/directInstallationService';

jest.mock('../src/lib/api', () => ({ post: jest.fn() }));
const testGlobals = global as typeof global & { FormData: unknown };
const originalFormData = testGlobals.FormData;
beforeAll(() => { testGlobals.FormData = require('react-native/Libraries/Network/FormData').default; });
afterAll(() => { testGlobals.FormData = originalFormData; });
beforeEach(() => {
  jest.clearAllMocks();
  (api.post as jest.Mock).mockResolvedValue({ data: { photo: 'saved-photo' } });
});

test('uploads the native file as multipart photo to the board index endpoint', async () => {
  const photo = { uri: 'file:///camera/image.jpg', name: 'camera.jpg', type: 'image/jpeg', size: 100 };
  await service.uploadBoardPhoto('store1', 2, photo);
  const [url, form, config] = (api.post as jest.Mock).mock.calls[0];
  expect(url).toBe('/direct-installations/store1/boards/2/photo');
  expect(form.getParts()).toEqual([expect.objectContaining({ fieldName: 'photo', uri: photo.uri, name: photo.name, type: photo.type })]);
  expect(config.headers['Content-Type']).toBe('multipart/form-data');
});

test('rejects an oversized image before making a request', async () => {
  await expect(service.uploadBoardPhoto('store1', 0, { uri: 'file:///large.jpg', name: 'large.jpg', type: 'image/jpeg', size: 4 * 1024 * 1024 + 1 })).rejects.toThrow('exceeds 4 MB');
  expect(api.post).not.toHaveBeenCalled();
});

test('uses the same rows and batch API contract as the web upload', async () => {
  const rows = [{ 'Dealer Code': 'D1' }];
  await service.createOrUpdate(rows, 'DI-test');
  expect(api.post).toHaveBeenCalledWith('/direct-installations', { rows, batchId: 'DI-test' });
});

test('provides clear errors for API failures, payload limits and timeouts', () => {
  expect(photoUploadError({ response: { data: { message: 'Storage unavailable' } } })).toBe('Storage unavailable');
  expect(photoUploadError({ response: { status: 413 } })).toContain('smaller image');
  expect(photoUploadError({ code: 'ECONNABORTED' })).toContain('retry');
});
