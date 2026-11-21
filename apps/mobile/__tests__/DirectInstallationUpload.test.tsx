import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { TouchableOpacity } from 'react-native';
import { pick } from '@react-native-documents/picker';
import { directInstallationService as service } from '../src/services/directInstallationService';
import { pickManyPhotos, pickOnePhoto } from '../src/utils/pickPhoto';
import Screen from '../src/screens/directInstallation/DirectInstallationUploadScreen';

jest.mock('@react-native-documents/picker', () => ({ pick: jest.fn(), types: {}, isErrorWithCode: () => false, errorCodes: {} }));
jest.mock('../src/context/ThemeContext', () => ({ useTheme: () => ({ theme: { colors: {} } }) }));
jest.mock('../src/context/AuthContext', () => ({ useAuth: () => ({ user: {} }) }));
jest.mock('../src/utils/roles', () => ({ isAdminRole: () => false }));
jest.mock('../src/services/modernDownloadService', () => ({ modernDownloadService: {} }));
jest.mock('../src/utils/pickPhoto', () => ({ pickManyPhotos: jest.fn(), pickOnePhoto: jest.fn() }));
jest.mock('react-native-toast-message', () => ({ show: jest.fn() }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('../src/services/directInstallationService', () => ({
  directInstallationService: { parse: jest.fn(), validate: jest.fn(), createOrUpdate: jest.fn(), uploadBoardPhoto: jest.fn() },
  photoUploadError: (e: any) => e?.response?.data?.message || e.message,
}));
jest.mock('../src/components/ui', () => {
  const { View, Text, TouchableOpacity: Touch } = require('react-native');
  return {
    Card: View,
    FormSection: View,
    StatusBadge: ({ label }: any) => <Text>{label}</Text>,
    Button: ({ label, onPress, disabled }: any) => <Touch accessibilityLabel={label} onPress={onPress} disabled={disabled}><Text>{label}</Text></Touch>,
    tone: {}, alpha: () => '',
  };
});

const photo = { uri: 'file:///camera/photo.jpg', name: 'any-camera-name.jpg', type: 'image/jpeg' };
const board = (no: string, hasPhoto = false) => ({ boardNo: no, rowNumber: Number(no) + 1, photoKeys: [`d1${no}`], hasPhoto });
let boards: any[], view: Renderer.ReactTestRenderer;
const button = (label: string) => view.root.findByProps({ accessibilityLabel: label });
const press = async (label: string) => { await act(async () => { await button(label).props.onPress(); }); };
const boardRows = () => view.root.findAllByType(TouchableOpacity).filter(n => n.props.onPress && !n.props.accessibilityLabel);
async function loadExcel() { await press('Choose Excel'); }
async function openStore() { await act(async () => { boardRows()[0].props.onPress(); }); }

beforeEach(async () => {
  jest.clearAllMocks();
  boards = [board('1')];
  (pick as jest.Mock).mockResolvedValue([{ uri: 'file:///sheet.xlsx', name: 'sheet.xlsx' }]);
  (service.parse as jest.Mock).mockResolvedValue({ rows: [{ 'Dealer Code': 'D1' }] });
  (service.validate as jest.Mock).mockImplementation(async () => ({ stores: [{ key: 'd1', dealerCode: 'D1', boards, errors: [], rowNumbers: [2] }], errors: [] }));
  (service.createOrUpdate as jest.Mock).mockImplementation(async () => ({ store: { _id: 'saved-store' }, boards: boards.map((b, index) => ({ index, boardNo: b.boardNo, photoKeys: b.photoKeys, hasPhoto: b.hasPhoto })) }));
  (service.uploadBoardPhoto as jest.Mock).mockResolvedValue({});
  (pickOnePhoto as jest.Mock).mockResolvedValue(photo);
  (pickManyPhotos as jest.Mock).mockResolvedValue([]);
  await act(async () => { view = Renderer.create(<Screen />); });
});
afterEach(async () => { await act(async () => { view.unmount(); }); });

test('imports successfully with no selected or saved photos', async () => {
  await loadExcel();
  expect(button('Import 1 store').props.disabled).toBe(false);
  await press('Import 1 store');
  expect(service.createOrUpdate).toHaveBeenCalledTimes(1);
  expect(service.uploadBoardPhoto).not.toHaveBeenCalled();
  expect(button('View list')).toBeTruthy();
});

test('keeps saved photos when no replacement is selected', async () => {
  boards = [board('1', true)];
  await loadExcel(); await press('Import 1 store');
  expect(service.uploadBoardPhoto).not.toHaveBeenCalled();
});

test('uploads an arbitrary filename to its selected board', async () => {
  boards = [board('1', true)];
  await loadExcel(); await openStore();
  await act(async () => { await boardRows()[1].props.onPress(); });
  await press('Import 1 store');
  expect(service.uploadBoardPhoto).toHaveBeenCalledWith('saved-store', 0, photo);
});

test('uploads several matched gallery images and skips optional missing ones', async () => {
  boards = [board('1'), board('2'), board('3')];
  const photos = [{ ...photo, name: 'D1_1.jpg' }, { ...photo, name: 'D1_2.jpg' }];
  (pickManyPhotos as jest.Mock).mockResolvedValue(photos);
  await loadExcel(); await press('Pick from gallery'); await press('Import 1 store');
  expect(service.uploadBoardPhoto).toHaveBeenCalledTimes(2);
  expect(service.uploadBoardPhoto).toHaveBeenNthCalledWith(1, 'saved-store', 0, photos[0]);
  expect(service.uploadBoardPhoto).toHaveBeenNthCalledWith(2, 'saved-store', 1, photos[1]);
});

test('shows the upload error and retries only failed boards on the existing store', async () => {
  boards = [board('1'), board('2')];
  (pickManyPhotos as jest.Mock).mockResolvedValue([{ ...photo, name: 'D1_1.jpg' }, { ...photo, name: 'D1_2.jpg' }]);
  (service.uploadBoardPhoto as jest.Mock).mockResolvedValueOnce({}).mockRejectedValueOnce({ response: { data: { message: 'Storage unavailable' } } });
  await loadExcel(); await press('Pick from gallery'); await press('Import 1 store');
  expect(JSON.stringify(view.toJSON())).toContain('Storage unavailable');
  await press('Retry failed');
  expect(service.createOrUpdate).toHaveBeenCalledTimes(1);
  expect(service.uploadBoardPhoto).toHaveBeenCalledTimes(3);
  expect(service.uploadBoardPhoto).toHaveBeenLastCalledWith('saved-store', 1, expect.anything());
});

test('ignores duplicate import taps while a save is pending', async () => {
  let finish: (result: any) => void;
  (service.createOrUpdate as jest.Mock).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  await loadExcel();
  await act(async () => {
    const onPress = button('Import 1 store').props.onPress;
    const first = onPress(); const second = onPress();
    finish!({ store: { _id: 'saved-store' }, boards: [] });
    await Promise.all([first, second]);
  });
  expect(service.createOrUpdate).toHaveBeenCalledTimes(1);
});

test('does not reuse photos from the previous spreadsheet', async () => {
  await loadExcel(); await openStore();
  await act(async () => { await boardRows()[1].props.onPress(); });
  await press('Change file (sheet.xlsx)');
  await press('Import 1 store');
  expect(service.uploadBoardPhoto).not.toHaveBeenCalled();
});
