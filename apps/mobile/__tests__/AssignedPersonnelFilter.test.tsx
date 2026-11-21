import React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import AssignedPersonnelFilter from '../src/components/AssignedPersonnelFilter';
import { storeService } from '../src/services/storeService';

jest.mock('../src/services/storeService', () => ({ storeService: { getAssignedPersonnel: jest.fn() } }));
jest.mock('../src/context/ThemeContext', () => ({
  useTheme: () => ({ theme: { colors: { primary: 'gold', text: 'black', textSecondary: 'gray', border: 'silver' } } }),
}));
jest.mock('lucide-react-native', () => ({ CheckSquare: 'CheckSquare', Square: 'Square', Users: 'Users' }));
jest.mock('../src/components/ui', () => {
  const React = require('react');
  return {
    Button: (props: any) => React.createElement('test-button', props),
    SearchBar: (props: any) => React.createElement('test-search', props),
    BottomSheet: ({ visible, children, footer, onClose }: any) => visible
      ? React.createElement('test-sheet', { onClose }, children, footer) : null,
  };
});

const people = [
  { _id: 'a', name: 'Same Name', email: 'one@example.test' },
  { _id: 'b', name: 'Same Name', email: 'two@example.test' },
  { _id: 'c', name: 'Other Person', email: 'three@example.test' },
];
const button = (tree: ReactTestRenderer, label: string) => tree.root.findAllByType('test-button' as any).find((node) => node.props.label === label)!;
let tree: ReactTestRenderer;
beforeEach(() => {
  jest.clearAllMocks();
  (storeService.getAssignedPersonnel as jest.Mock).mockResolvedValue({ personnel: people });
});
afterEach(() => { if (tree) act(() => tree.unmount()); });

test('searches names and applies distinct personnel IDs even when names match', async () => {
  const onChange = jest.fn();
  await act(async () => { tree = create(<AssignedPersonnelFilter stage="RECCE" selected={['a']} onChange={onChange} />); });
  expect(storeService.getAssignedPersonnel).toHaveBeenCalledWith('RECCE');
  act(() => tree.root.findAllByType('test-button' as any)[0].props.onPress());
  act(() => tree.root.findByType('test-search' as any).props.onChangeText('same name'));
  const rows = tree.root.findAll((node) => node.props.accessibilityRole === 'checkbox' && node.props.accessibilityLabel === 'Same Name, two@example.test');
  act(() => rows[0].props.onPress());
  expect(onChange).not.toHaveBeenCalled();
  act(() => button(tree, 'Apply').props.onPress());
  expect(onChange).toHaveBeenCalledWith(['a', 'b']);
});

test('clear and apply removes the installation personnel constraint', async () => {
  const onChange = jest.fn();
  await act(async () => { tree = create(<AssignedPersonnelFilter stage="INSTALLATION" selected={['b']} onChange={onChange} />); });
  expect(storeService.getAssignedPersonnel).toHaveBeenCalledWith('INSTALLATION');
  act(() => tree.root.findAllByType('test-button' as any)[0].props.onPress());
  act(() => button(tree, 'Clear').props.onPress());
  act(() => button(tree, 'Apply').props.onPress());
  expect(onChange).toHaveBeenCalledWith([]);
});

test('closing the sheet discards unapplied selections', async () => {
  const onChange = jest.fn();
  await act(async () => { tree = create(<AssignedPersonnelFilter stage="RECCE" selected={['a']} onChange={onChange} />); });
  act(() => tree.root.findAllByType('test-button' as any)[0].props.onPress());
  act(() => button(tree, 'Clear').props.onPress());
  act(() => tree.root.findByType('test-sheet' as any).props.onClose());
  expect(onChange).not.toHaveBeenCalled();
  act(() => tree.root.findAllByType('test-button' as any)[0].props.onPress());
  act(() => button(tree, 'Apply').props.onPress());
  expect(onChange).toHaveBeenCalledWith(['a']);
});

test('offers retry when personnel cannot be loaded', async () => {
  (storeService.getAssignedPersonnel as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await act(async () => { tree = create(<AssignedPersonnelFilter stage="RECCE" selected={[]} onChange={jest.fn()} />); });
  act(() => tree.root.findAllByType('test-button' as any)[0].props.onPress());
  await act(async () => { button(tree, 'Retry loading personnel').props.onPress(); });
  expect(storeService.getAssignedPersonnel).toHaveBeenCalledTimes(2);
  expect(tree.root.findAllByType('test-button' as any).some((node) => node.props.label === 'Retry loading personnel')).toBe(false);
});
