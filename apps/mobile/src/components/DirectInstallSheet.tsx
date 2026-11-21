/**
 * Send new stores straight to an installer, skipping the recce
 * (POST /stores/direct-install). One store: enter its boards here.
 * Several: each store's own size and board type become its board.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { Plus, Trash2, Zap } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import api from '../lib/api';
import { useTheme } from '../context/ThemeContext';
import { directInstallationService } from '../services/directInstallationService';
import { PersonList, usePeople } from './TransferSheet';
import { BottomSheet, Button, Chip, FormSection, TextField, tone } from './ui';

const DIRECT_ASSIGNABLE = ['UPLOADED', 'MANUALLY_ADDED', 'RECCE_ASSIGNED'];
/** New store (or recce not started) that can go straight to installation. */
export const canDirectInstall = (store: any) => DIRECT_ASSIGNABLE.includes(String(store?.currentStatus)) && !store?.recce?.submittedDate;

type ClientElement = { elementId: string; elementName: string; customRate: number };
type BoardRow = { elementId: string; width: string; height: string; unit: 'ft' | 'in'; quantity: string };
const sqftOf = (b: BoardRow) => {
  const f = b.unit === 'in' ? 1 / 12 : 1;
  return (Number(b.width) || 0) * f * ((Number(b.height) || 0) * f);
};
const inr = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;

export function DirectInstallSheet({
  visible,
  onClose,
  stores,
  onDone,
  showMoney = true,
}: {
  visible: boolean;
  onClose: () => void;
  stores: any[];
  onDone?: () => void;
  showMoney?: boolean;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { people, loading } = usePeople('INSTALLATION', visible);
  const eligible = useMemo(() => stores.filter(canDirectInstall), [stores]);
  const single = eligible.length === 1 ? eligible[0] : null;
  const clientId = single ? single.clientId?._id || single.clientId : null;

  const [installer, setInstaller] = useState('');
  const [elements, setElements] = useState<ClientElement[]>([]);
  const [boards, setBoards] = useState<BoardRow[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setInstaller('');
    setElements([]);
    setBoards([]);
    if (!single || !clientId) return;
    api
      .get(`/clients/${clientId}`)
      .then((r) => {
        const els: ClientElement[] = (r.data?.elements || []).map((e: any) => ({ elementId: String(e.elementId), elementName: e.elementName, customRate: Number(e.customRate) || 0 }));
        setElements(els);
        const type = String(single.specs?.type || '').trim().toLowerCase();
        const match = els.find((e) => e.elementName.trim().toLowerCase() === type);
        setBoards([{ elementId: match?.elementId || '', width: single.specs?.width ? String(single.specs.width) : '', height: single.specs?.height ? String(single.specs.height) : '', unit: 'ft', quantity: String(single.specs?.qty || 1) }]);
      })
      .catch(() => Toast.show({ type: 'error', text1: "Could not load the client's elements" }));
  }, [visible, single?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setBoard = (i: number, patch: Partial<BoardRow>) => setBoards((p) => p.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const rateOf = (id: string) => elements.find((e) => e.elementId === id)?.customRate || 0;
  const total = boards.reduce((a, b) => a + sqftOf(b) * rateOf(b.elementId) * (Number(b.quantity) || 1), 0);
  const boardsValid = boards.length > 0 && boards.every((b) => b.elementId && Number(b.width) > 0 && Number(b.height) > 0 && Number(b.quantity) >= 1);

  const submit = async () => {
    if (!installer) return Toast.show({ type: 'error', text1: 'Pick an installer' });
    if (single && !boardsValid) return Toast.show({ type: 'error', text1: 'Every board needs an element, width and height' });
    setBusy(true);
    try {
      const items = single
        ? [{ storeId: single._id, boards: boards.map((b) => ({ elementId: b.elementId, width: Number(b.width), height: Number(b.height), unit: b.unit, quantity: Number(b.quantity) || 1 })) }]
        : eligible.map((st) => ({ storeId: st._id }));
      const data = await directInstallationService.directInstall(installer, items);
      Toast.show({
        type: 'success',
        text1: data?.message || 'Sent to installer',
        text2: data?.skipped?.length ? data.skipped.map((x: any) => `${x.dealerCode}: ${x.reason}`).join(', ') : undefined,
      });
      onDone?.();
      onClose();
    } catch (e: any) {
      Toast.show({ type: 'error', text1: e?.response?.data?.message || 'Direct installation failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={() => !busy && onClose()}
      title="Direct installation"
      subtitle={single ? `${single.storeName || single.dealerCode} · skip recce` : `${eligible.length} stores · skip recce`}
      icon={<Zap size={18} color={c.text} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Cancel" variant="outline" flex onPress={onClose} disabled={busy} />
          <Button label="Send to installer" variant="primary" flex loading={busy} disabled={!installer || !eligible.length || (!!single && (!boardsValid || !clientId))} onPress={submit} />
        </View>
      }
    >
      {stores.length > eligible.length && (
        <Text style={{ color: tone.warning, fontSize: 12, marginBottom: 8 }}>{stores.length - eligible.length} store(s) skipped: the recce already started or finished.</Text>
      )}

      {single ? (
        !clientId ? (
          <Text style={{ color: tone.danger, fontSize: 13, marginBottom: 12 }}>This store has no client, so element rates are unknown. Edit the store and set its client first.</Text>
        ) : (
          <FormSection
            step={1}
            title="Boards"
            right={
              <TouchableOpacity onPress={() => setBoards((p) => [...p, { elementId: '', width: '', height: '', unit: 'ft', quantity: '1' }])} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Plus size={14} color={c.text} />
                <Text style={{ color: c.text, fontWeight: '700', fontSize: 12 }}>Add board</Text>
              </TouchableOpacity>
            }
          >
            {boards.map((b, i) => (
              <View key={i} style={{ borderWidth: 1, borderColor: c.border, borderRadius: 12, padding: 10, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ color: c.text, fontWeight: '800', flex: 1 }}>Board {i + 1}</Text>
                  {boards.length > 1 && (
                    <TouchableOpacity onPress={() => setBoards((p) => p.filter((_, j) => j !== i))} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Trash2 size={16} color={tone.danger} />
                    </TouchableOpacity>
                  )}
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {elements.map((el) => (
                    <Chip key={el.elementId} label={showMoney ? `${el.elementName} · ${inr(el.customRate)}` : el.elementName} active={b.elementId === el.elementId} onPress={() => setBoard(i, { elementId: el.elementId })} />
                  ))}
                  {elements.length === 0 && <Text style={{ color: c.textSecondary, fontSize: 12 }}>No elements mapped to this client</Text>}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <TextField label="Width" value={b.width} onChangeText={(t) => setBoard(i, { width: t })} keyboardType="decimal-pad" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextField label="Height" value={b.height} onChangeText={(t) => setBoard(i, { height: t })} keyboardType="decimal-pad" />
                  </View>
                  <View style={{ width: 70 }}>
                    <TextField label="Qty" value={b.quantity} onChangeText={(t) => setBoard(i, { quantity: t })} keyboardType="number-pad" />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Chip label="ft" active={b.unit === 'ft'} onPress={() => setBoard(i, { unit: 'ft' })} />
                  <Chip label="in" active={b.unit === 'in'} onPress={() => setBoard(i, { unit: 'in' })} />
                  <Text style={{ color: c.textSecondary, fontSize: 12, marginLeft: 'auto' }}>
                    {sqftOf(b).toFixed(2)} sq.ft{showMoney && b.elementId ? ` · ${inr(sqftOf(b) * rateOf(b.elementId) * (Number(b.quantity) || 1))}` : ''}
                  </Text>
                </View>
              </View>
            ))}
            {showMoney && boards.length > 0 && <Text style={{ color: c.text, fontWeight: '800', textAlign: 'right' }}>Total {inr(total)}</Text>}
          </FormSection>
        )
      ) : (
        <Text style={{ color: c.text, fontSize: 13, marginBottom: 12 }}>
          Each store gets one board from its own size and board type. Stores without a size, or whose board type isn't a client element, are skipped. Open those one at a time to enter boards.
        </Text>
      )}

      <FormSection step={single ? 2 : 1} title="Installer">
        <PersonList people={people} loading={loading} value={installer} onChange={setInstaller} />
      </FormSection>
      <Text style={{ color: c.textSecondary, fontSize: 12 }}>
        The recce is marked done and approved, and the store appears in the installer's app. Recce photos can be added later from Direct Installation.
      </Text>
    </BottomSheet>
  );
}
