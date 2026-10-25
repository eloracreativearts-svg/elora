/**
 * Move recce / installation jobs to another person — one store, several, or
 * everything a person still has pending. Same rules as the web portal and
 * POST /stores/transfer: only while nobody has submitted work.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, Alert } from 'react-native';
import { ArrowRightLeft, Check } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useTheme } from '../context/ThemeContext';
import { storeService } from '../services/storeService';
import { userService } from '../services/userService';
import { BottomSheet, Button, FormSection, TextField, tone, alpha } from './ui';

export type TransferStage = 'RECCE' | 'INSTALLATION';

const TRANSFERABLE: Record<TransferStage, string[]> = {
  RECCE: ['RECCE_ASSIGNED', 'RECCE_REJECTED'],
  INSTALLATION: ['INSTALLATION_ASSIGNED', 'INSTALLATION_REJECTED', 'RECCE_APPROVED'],
};
const assigneeOf = (store: any, stage: TransferStage) =>
  stage === 'RECCE' ? store?.workflow?.recceAssignedTo : store?.workflow?.installationAssignedTo;

/** Can this store's job move to someone else right now? */
export const canTransfer = (store: any, stage: TransferStage) =>
  !!assigneeOf(store, stage) && TRANSFERABLE[stage].includes(String(store?.currentStatus));

/** Can the person be taken off without a replacement? Only before they started (same rule as the API). */
export const canUnassign = (store: any, stage: TransferStage) =>
  !!assigneeOf(store, stage) &&
  (stage === 'RECCE' ? ['RECCE_ASSIGNED'] : ['INSTALLATION_ASSIGNED', 'RECCE_APPROVED']).includes(String(store?.currentStatus));

/** Ask, then take the recce / installation person off the store (it goes back one step). */
export const confirmUnassign = (store: any, stage: TransferStage, onDone?: () => void) => {
  const what = stage === 'RECCE' ? 'recce' : 'installation';
  const person = assigneeOf(store, stage)?.name || 'the assigned person';
  Alert.alert(
    `Unassign ${what}?`,
    `${store?.storeName || store?.dealerCode || 'This store'} will be taken off ${person} and go back to ${stage === 'RECCE' ? 'New store' : 'Recce approved'}. To hand it to someone else instead, use Transfer.`,
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unassign',
        style: 'destructive',
        onPress: async () => {
          try {
            const data = await storeService.unassign([store._id], stage);
            Toast.show({ type: 'success', text1: data?.message || 'Unassigned' });
            onDone?.();
          } catch (e: any) {
            Toast.show({ type: 'error', text1: e?.response?.data?.message || 'Unassign failed' });
          }
        },
      },
    ]
  );
};

type Person = { _id: string; name: string; email?: string };

export const usePeople = (stage: TransferStage, enabled: boolean) => {
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    userService
      .getByRole(stage)
      .then((d: any) => setPeople((d?.users || []).sort((a: Person, b: Person) => a.name.localeCompare(b.name))))
      .catch(() => setPeople([]))
      .finally(() => setLoading(false));
  }, [stage, enabled]);
  return { people, loading };
};

export function PersonList({ people, loading, value, onChange, exclude = [] }: { people: Person[]; loading: boolean; value: string; onChange: (id: string) => void; exclude?: string[] }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [q, setQ] = useState('');
  const list = people.filter((p) => !exclude.includes(p._id) && `${p.name} ${p.email || ''}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <View style={{ gap: 8 }}>
      <TextField value={q} onChangeText={setQ} placeholder="Search people" autoCapitalize="none" />
      {loading ? (
        <Text style={{ color: c.textSecondary, fontSize: 13 }}>Loading…</Text>
      ) : list.length === 0 ? (
        <Text style={{ color: c.textSecondary, fontSize: 13 }}>No one found</Text>
      ) : (
        list.map((p) => {
          const active = value === p._id;
          return (
            <TouchableOpacity
              key={p._id}
              onPress={() => onChange(p._id)}
              activeOpacity={0.8}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 12,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: active ? c.primary : c.border,
                backgroundColor: active ? alpha(c.primary, 0.12) : c.surface,
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontWeight: '700', fontSize: 14 }}>{p.name}</Text>
                {p.email ? <Text style={{ color: c.textSecondary, fontSize: 12 }}>{p.email}</Text> : null}
              </View>
              {active && <Check size={18} color={c.text} />}
            </TouchableOpacity>
          );
        })
      )}
    </View>
  );
}

/** Transfer one or several stores' recce or installation job. */
export function TransferSheet({
  visible,
  onClose,
  stage,
  stores,
  onDone,
}: {
  visible: boolean;
  onClose: () => void;
  stage: TransferStage;
  stores: any[];
  onDone?: () => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { people, loading } = usePeople(stage, visible);
  const [to, setTo] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (visible) {
      setTo('');
      setReason('');
    }
  }, [visible]);

  const eligible = useMemo(() => stores.filter((st) => canTransfer(st, stage)), [stores, stage]);
  const what = stage === 'RECCE' ? 'recce' : 'installation';
  const current = eligible.length === 1 ? assigneeOf(eligible[0], stage) : null;
  const currentId = current ? String(current._id || current) : '';

  const submit = async () => {
    if (!to) {
      Toast.show({ type: 'error', text1: 'Pick who takes over' });
      return;
    }
    setBusy(true);
    try {
      const data = await storeService.transfer(eligible.map((st) => st._id), to, stage, reason.trim() || undefined);
      Toast.show({
        type: 'success',
        text1: data?.message || 'Transferred',
        text2: data?.skipped?.length ? data.skipped.map((x: any) => `${x.dealerCode}: ${x.reason}`).join(', ') : undefined,
      });
      onDone?.();
      onClose();
    } catch (e: any) {
      Toast.show({ type: 'error', text1: e?.response?.data?.message || 'Transfer failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={() => !busy && onClose()}
      title={`Transfer ${what}`}
      subtitle={
        eligible.length === 1
          ? `${eligible[0].storeName || eligible[0].dealerCode} · now with ${current?.name || '—'}`
          : `${eligible.length} stores`
      }
      icon={<ArrowRightLeft size={18} color={c.text} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label="Cancel" variant="outline" flex onPress={onClose} disabled={busy} />
          <Button label="Transfer" variant="primary" flex loading={busy} disabled={!to || eligible.length === 0} onPress={submit} />
        </View>
      }
    >
      {stores.length > eligible.length && (
        <Text style={{ color: tone.warning, fontSize: 12, marginBottom: 8 }}>
          {stores.length - eligible.length} store(s) skipped: no {what} person yet, or the {what} was already submitted.
        </Text>
      )}
      <FormSection step={1} title="New person">
        <PersonList people={people} loading={loading} value={to} onChange={setTo} exclude={currentId ? [currentId] : []} />
      </FormSection>
      <FormSection step={2} title="Reason" description="Optional. Kept in the store's history.">
        <TextField value={reason} onChangeText={setReason} placeholder="e.g. on leave" maxLength={300} />
      </FormSection>
      <Text style={{ color: c.textSecondary, fontSize: 12 }}>
        Status and any saved work stay as they are. The job leaves the old person's list and appears in the new person's app when they refresh.
      </Text>
    </BottomSheet>
  );
}

/** Move everything a person hasn't submitted yet. */
export function TransferAllSheet({
  visible,
  onClose,
  user,
  onDone,
}: {
  visible: boolean;
  onClose: () => void;
  user: { _id: string; name: string } | null;
  onDone?: () => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [counts, setCounts] = useState<{ recce: number; installation: number } | null>(null);
  const [recceTo, setRecceTo] = useState('');
  const [installTo, setInstallTo] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const recce = usePeople('RECCE', visible && !!counts?.recce);
  const install = usePeople('INSTALLATION', visible && !!counts?.installation);

  useEffect(() => {
    if (!visible || !user) return;
    setCounts(null);
    setRecceTo('');
    setInstallTo('');
    setReason('');
    storeService
      .getPendingWork(user._id)
      .then((d: any) => setCounts(d?.counts || { recce: 0, installation: 0 }))
      .catch(() => setCounts({ recce: 0, installation: 0 }));
  }, [visible, user?._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const nothing = !!counts && !counts.recce && !counts.installation;
  const submit = async () => {
    if (!user) return;
    setBusy(true);
    try {
      const data = await storeService.transferUserWork({
        fromUserId: user._id,
        recceToUserId: counts?.recce ? recceTo || undefined : undefined,
        installationToUserId: counts?.installation ? installTo || undefined : undefined,
        reason: reason.trim() || undefined,
      });
      Toast.show({ type: 'success', text1: data?.message || 'Moved' });
      onDone?.();
      onClose();
    } catch (e: any) {
      Toast.show({ type: 'error', text1: e?.response?.data?.message || 'Transfer failed' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={() => !busy && onClose()}
      title="Transfer pending work"
      subtitle={user ? `Everything ${user.name} hasn't submitted yet` : undefined}
      icon={<ArrowRightLeft size={18} color={c.text} />}
      footer={
        nothing ? (
          <Button label="Close" variant="outline" onPress={onClose} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Cancel" variant="outline" flex onPress={onClose} disabled={busy} />
            <Button label="Transfer" variant="primary" flex loading={busy} disabled={!counts || (!recceTo && !installTo)} onPress={submit} />
          </View>
        )
      }
    >
      {!counts ? (
        <Text style={{ color: c.textSecondary }}>Checking pending work…</Text>
      ) : nothing ? (
        <Text style={{ color: c.text }}>{user?.name} has no pending recce or installation jobs.</Text>
      ) : (
        <>
          {counts.recce > 0 && (
            <FormSection step={1} title={`${counts.recce} recce job${counts.recce === 1 ? '' : 's'} → move to`}>
              <PersonList people={recce.people} loading={recce.loading} value={recceTo} onChange={setRecceTo} exclude={user ? [user._id] : []} />
            </FormSection>
          )}
          {counts.installation > 0 && (
            <FormSection step={counts.recce > 0 ? 2 : 1} title={`${counts.installation} installation job${counts.installation === 1 ? '' : 's'} → move to`}>
              <PersonList people={install.people} loading={install.loading} value={installTo} onChange={setInstallTo} exclude={user ? [user._id] : []} />
            </FormSection>
          )}
          <FormSection title="Reason" description="Optional. Kept in each store's history.">
            <TextField value={reason} onChangeText={setReason} placeholder="e.g. on leave this week" maxLength={300} />
          </FormSection>
          <Text style={{ color: c.textSecondary, fontSize: 12 }}>Leave a person empty to keep that kind of work with {user?.name}.</Text>
        </>
      )}
    </BottomSheet>
  );
}

/** Who had each job, newest first. */
export function TransferHistory({ history }: { history?: any[] }) {
  const { theme } = useTheme();
  const c = theme.colors;
  if (!history?.length) return null;
  return (
    <View style={{ gap: 10 }}>
      {[...history].reverse().map((h, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 6, backgroundColor: h.action === 'UNASSIGN' ? tone.danger : tone.warning }} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 13 }}>
              <Text style={{ fontWeight: '800' }}>{h.stage === 'RECCE' ? 'Recce' : 'Installation'}</Text>
              {h.action === 'UNASSIGN' ? ` taken off ${h.fromName || '—'}` : ` moved from ${h.fromName || '—'} to `}
              {h.action !== 'UNASSIGN' && <Text style={{ fontWeight: '800' }}>{h.toName || '—'}</Text>}
            </Text>
            <Text style={{ color: c.textSecondary, fontSize: 11, marginTop: 1 }}>
              {h.at ? new Date(h.at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : ''} · by {h.byName || '—'}
              {h.reason ? ` · "${h.reason}"` : ''}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}
