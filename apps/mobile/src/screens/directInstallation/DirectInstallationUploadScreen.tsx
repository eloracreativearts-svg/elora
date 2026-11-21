/**
 * Bulk upload of direct installations from the phone.
 *  1. Download the template (blank, or with existing data)
 *  2. Pick the filled Excel — the server reads it and checks every row
 *  3. Optionally add recce photos: tap a board (camera / gallery), or
 *     pick several from the gallery and they match by name (DEALERCODE_BOARDNO)
 *  4. Import — stores are created / updated one by one, then their photos go up
 */
import React, { useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { pick, types, isErrorWithCode, errorCodes } from '@react-native-documents/picker';
import { AlertTriangle, CheckCircle2, ChevronDown, FileSpreadsheet, ImagePlus, Images, RotateCcw, Upload, XCircle } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { modernDownloadService } from '../../services/modernDownloadService';
import { directInstallationService, PhotoFile, photoUploadError } from '../../services/directInstallationService';
import { isAdminRole } from '../../utils/roles';
import { pickManyPhotos, pickOnePhoto } from '../../utils/pickPhoto';
import { Card, Button, FormSection, StatusBadge, tone, alpha } from '../../components/ui';

const squash = (v: any) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const photoKey = (name: string) => squash(name.replace(/\.[a-z0-9]{2,5}$/i, ''));
const dealerOf = (row: Record<string, any>) => {
  const k = Object.keys(row).find((h) => squash(h) === 'dealercode');
  return k ? String(row[k] ?? '').trim() : '';
};
const inr = (v?: number) => (v === undefined ? '—' : `₹${Math.round(v).toLocaleString('en-IN')}`);

type VBoard = { rowNumber: number; boardNo: string; elementName: string; width: number; height: number; unit: string; quantity: number; sqft: number; cost?: number; photoKeys: string[]; hasPhoto?: boolean };
type VStore = { key: string; dealerCode: string; storeName: string; clientCode: string; clientName: string; city: string; installerName: string; rowNumbers: number[]; boards: VBoard[]; totalCost?: number; errors: string[]; mode?: 'create' | 'update' };
type Outcome = { state: 'waiting' | 'working' | 'done' | 'failed'; message?: string; storeDbId?: string; failedBoards?: Array<{ index: number; boardNo: string; keys: string[]; error?: string }> };

export default function DirectInstallationUploadScreen({ navigation }: { navigation?: { navigate: (screen: string, params?: any) => void } } = {}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { user } = useAuth();
  const showMoney = isAdminRole(user);

  const [fileName, setFileName] = useState('');
  const [rows, setRows] = useState<any[]>([]);
  const [validation, setValidation] = useState<{ stores: VStore[]; errors: Array<{ row: number; message: string }> } | null>(null);
  const [checking, setChecking] = useState(false);
  const [templateBusy, setTemplateBusy] = useState('');
  // photos by board key (store key + board no), plus gallery picks matched by name
  const [boardPhotos, setBoardPhotos] = useState<Record<string, PhotoFile>>({});
  const [namedPhotos, setNamedPhotos] = useState<Record<string, PhotoFile>>({});
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [importing, setImporting] = useState(false);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [batchId, setBatchId] = useState('');
  const importInProgress = useRef(false);

  const boardKey = (st: VStore, b: VBoard) => `${st.key}::${b.boardNo}`;
  const photoFor = (st: VStore, b: VBoard): PhotoFile | undefined => boardPhotos[boardKey(st, b)] || b.photoKeys.map((k) => namedPhotos[k]).find(Boolean);
  const needsPhoto = (st: VStore, b: VBoard) => !b.hasPhoto && !photoFor(st, b);

  const downloadTemplate = async (prefill: boolean) => {
    setTemplateBusy(prefill ? 'data' : 'blank');
    try {
      const blob = await directInstallationService.template(prefill);
      await modernDownloadService.downloadExcel({ blob, filename: prefill ? `Direct_Installation_Data_${new Date().toISOString().split('T')[0]}` : 'Direct_Installation_Template' });
    } catch {
      Toast.show({ type: 'error', text1: 'Could not download the template' });
    } finally {
      setTemplateBusy('');
    }
  };

  const chooseExcel = async () => {
    if (importInProgress.current || checking) return;
    try {
      const [res] = await pick({ type: [types.xlsx, types.xls] });
      if (!res?.uri) return;
      setChecking(true);
      setValidation(null);
      setOutcomes({});
      const parsed = await directInstallationService.parse({ uri: res.uri, name: res.name || 'upload.xlsx', type: res.type || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      if (!parsed?.rows?.length) {
        Toast.show({ type: 'error', text1: 'No rows found in the sheet' });
        return;
      }
      setFileName(res.name || 'Excel');
      setRows(parsed.rows);
      setBoardPhotos({});
      setNamedPhotos({});
      setBatchId('');
      setExpanded(new Set());
      setValidation(await directInstallationService.validate(parsed.rows));
    } catch (e: any) {
      if (isErrorWithCode(e) && e.code === errorCodes.OPERATION_CANCELED) return;
      Toast.show({ type: 'error', text1: e?.response?.data?.message || 'Could not read the file' });
    } finally {
      setChecking(false);
    }
  };

  const pickGalleryPhotos = async () => {
    const files = await pickManyPhotos();
    if (!files.length) return;
    const next = { ...namedPhotos };
    files.forEach((f) => (next[photoKey(f.name)] = f));
    setNamedPhotos(next);
    const matched = (validation?.stores || []).flatMap((st) => st.boards).filter((b) => b.photoKeys.some((k) => next[k])).length;
    Toast.show({ type: 'info', text1: `${files.length} photo${files.length === 1 ? '' : 's'} picked`, text2: `${matched} matched to boards by name. Tap a board to add the rest.` });
  };

  const addBoardPhoto = async (st: VStore, b: VBoard) => {
    const p = await pickOnePhoto(`${st.dealerCode} · board ${b.boardNo}`);
    if (p) setBoardPhotos((prev) => ({ ...prev, [boardKey(st, b)]: p }));
  };

  const summary = useMemo(() => {
    const stores = validation?.stores || [];
    return {
      stores: stores.length,
      updates: stores.filter((s) => s.mode === 'update').length,
      boards: stores.reduce((a, s) => a + s.boards.length, 0),
      errors: validation?.errors.length || 0,
      missing: stores.reduce((a, s) => a + s.boards.filter((b) => needsPhoto(s, b)).length, 0),
      cost: stores.reduce((a, s) => a + (s.totalCost || 0), 0),
    };
  }, [validation, boardPhotos, namedPhotos]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = !!validation && !checking && summary.stores > 0 && summary.errors === 0;
  const doneCount = Object.values(outcomes).filter((o) => o.state === 'done').length;
  const failedKeys = Object.entries(outcomes).filter(([, o]) => o.state === 'failed').map(([k]) => k);
  const finished = !importing && Object.keys(outcomes).length > 0;

  const runImport = async (only?: string[]) => {
    if (!validation || checking || importInProgress.current || summary.errors) return;
    importInProgress.current = true;
    const id = batchId || `DI-${Date.now()}`;
    setBatchId(id);
    setImporting(true);
    const targets = validation.stores.filter((st) => !only || only.includes(st.key));
    if (!only) setOutcomes((previous) => Object.fromEntries(targets.map((st) => [st.key, { ...previous[st.key], state: 'waiting' } as Outcome])));
    for (const st of targets) {
      const prev = outcomes[st.key];
      setOutcomes((o) => ({ ...o, [st.key]: { ...o[st.key], state: 'working', message: undefined } }));
      try {
        let storeDbId = prev?.storeDbId;
        let boards = prev?.failedBoards;
        if (!storeDbId) {
          const data = await directInstallationService.createOrUpdate(rows.filter((r) => dealerOf(r).toLowerCase() === st.key), id);
          storeDbId = data.store._id as string;
          boards = (data.boards || []).map((b: any) => ({ index: b.index, boardNo: b.boardNo, keys: b.photoKeys }));
        }
        const failed: NonNullable<Outcome['failedBoards']> = [];
        for (const b of boards || []) {
          const vb = st.boards.find((x) => x.boardNo === b.boardNo);
          const file = vb ? photoFor(st, vb) : b.keys.map((k) => namedPhotos[k]).find(Boolean);
          if (!file) continue; // Photos are optional; keep any saved photo.
          try {
            await directInstallationService.uploadBoardPhoto(storeDbId!, b.index, file);
          } catch (e: any) {
            failed.push({ ...b, error: photoUploadError(e) });
          }
        }
        setOutcomes((o) => ({
          ...o,
          [st.key]: failed.length
            ? { state: 'failed', storeDbId, failedBoards: failed, message: `Store saved. ${failed.map((x) => `Board ${x.boardNo}: ${x.error}`).join('; ')}` }
            : { state: 'done', storeDbId },
        }));
      } catch (e: any) {
        setOutcomes((o) => ({ ...o, [st.key]: { ...o[st.key], state: 'failed', message: e?.response?.data?.message || e?.message || 'Failed' } }));
      }
    }
    setImporting(false);
    importInProgress.current = false;
  };

  const reset = () => {
    setFileName('');
    setRows([]);
    setValidation(null);
    setBoardPhotos({});
    setNamedPhotos({});
    setOutcomes({});
    setBatchId('');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 140, gap: 12 }}>
        <Card>
          <FormSection step={1} title="Template" description="Blank for new stores, or with your existing direct installations to correct them.">
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button label="Blank" variant="outline" flex loading={templateBusy === 'blank'} disabled={!!templateBusy} onPress={() => downloadTemplate(false)} />
              <Button label="With data" variant="outline" flex loading={templateBusy === 'data'} disabled={!!templateBusy} onPress={() => downloadTemplate(true)} />
            </View>
          </FormSection>
          <FormSection step={2} title="Filled Excel" description="Every row is checked before anything is saved.">
            <Button label={fileName ? `Change file (${fileName})` : 'Choose Excel'} variant="primary" loading={checking} disabled={importing} icon={(col) => <FileSpreadsheet size={16} color={col} />} onPress={chooseExcel} />
          </FormSection>
          {validation && (
            <FormSection step={3} title="Recce photos (optional)" description="You can import without photos. Tap a board to take or choose any image, or pick several from the gallery: names like D1023_1.jpg match automatically.">
              <Button label="Pick from gallery" variant="outline" disabled={importing} icon={(col) => <Images size={16} color={col} />} onPress={pickGalleryPhotos} />
            </FormSection>
          )}
        </Card>

        {validation && (
          <Card>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              <Stat label={summary.updates ? `Stores (${summary.updates} update)` : 'Stores'} value={summary.stores} color={tone.info} />
              <Stat label="Boards" value={summary.boards} color={tone.violet} />
              <Stat label="Row errors" value={summary.errors} color={summary.errors ? tone.danger : tone.success} />
              <Stat label="Without photo (optional)" value={summary.missing} color={c.textSecondary} />
              {showMoney && <Stat label="Board cost" value={inr(summary.cost)} color={c.text} />}
            </View>
          </Card>
        )}

        {validation && validation.errors.length > 0 && (
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <AlertTriangle size={16} color={tone.danger} />
              <Text style={{ color: c.text, fontWeight: '800' }}>Fix these in the Excel, then choose it again</Text>
            </View>
            {validation.errors.slice(0, 60).map((e, i) => (
              <Text key={i} style={{ color: c.text, fontSize: 12, marginBottom: 4 }}>
                <Text style={{ color: tone.danger, fontWeight: '800' }}>Row {e.row}: </Text>
                {e.message}
              </Text>
            ))}
            {validation.errors.length > 60 && <Text style={{ color: c.textSecondary, fontSize: 12 }}>…and {validation.errors.length - 60} more</Text>}
          </Card>
        )}

        {validation?.stores.map((st) => {
          const o = outcomes[st.key];
          const open = expanded.has(st.key);
          const missing = st.boards.filter((b) => needsPhoto(st, b)).length;
          return (
            <Card key={st.key}>
              <TouchableOpacity onPress={() => setExpanded((p) => { const n = new Set(p); n.has(st.key) ? n.delete(st.key) : n.add(st.key); return n; })} activeOpacity={0.8}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: '800', fontSize: 15 }} numberOfLines={1}>{st.storeName || '—'}</Text>
                    <Text style={{ color: c.textSecondary, fontSize: 12 }} numberOfLines={1}>
                      {st.dealerCode} · {st.clientName || st.clientCode} · {st.installerName || '—'}
                    </Text>
                  </View>
                  {o ? (
                    <StatusBadge size="sm" label={o.state === 'done' ? 'Imported' : o.state === 'working' ? 'Uploading' : o.state === 'failed' ? 'Failed' : 'Waiting'} color={o.state === 'done' ? tone.success : o.state === 'failed' ? tone.danger : tone.info} />
                  ) : st.errors.length ? (
                    <StatusBadge size="sm" label={`${st.errors.length} error${st.errors.length === 1 ? '' : 's'}`} color={tone.danger} />
                  ) : (
                    <StatusBadge size="sm" label={`${st.mode === 'update' ? 'Update' : 'New'} · ${st.boards.length - missing}/${st.boards.length} photos`} color={missing ? tone.warning : tone.success} />
                  )}
                  <ChevronDown size={16} color={c.textSecondary} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
                </View>
                {o?.message ? <Text style={{ color: o.state === 'failed' ? tone.danger : c.textSecondary, fontSize: 12, marginTop: 4 }}>{o.message}</Text> : null}
              </TouchableOpacity>

              {open && (
                <View style={{ marginTop: 10, gap: 8 }}>
                  {st.errors.map((e, i) => (
                    <Text key={i} style={{ color: tone.danger, fontSize: 12 }}>{e}</Text>
                  ))}
                  {st.boards.map((b) => {
                    const f = photoFor(st, b);
                    return (
                      <TouchableOpacity key={b.boardNo} disabled={importing} onPress={() => addBoardPhoto(st, b)} activeOpacity={0.8} style={[styles.board, { borderColor: needsPhoto(st, b) ? tone.warning : c.border }]}>
                        {f ? (
                          <Image source={{ uri: f.uri }} style={styles.thumb} />
                        ) : (
                          <View style={[styles.thumb, { alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(b.hasPhoto ? tone.success : tone.warning, 0.12) }]}>
                            {b.hasPhoto ? <CheckCircle2 size={20} color={tone.success} /> : <ImagePlus size={20} color={tone.warning} />}
                          </View>
                        )}
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: c.text, fontWeight: '800', fontSize: 13 }}>Board {b.boardNo} · {b.elementName || '—'}</Text>
                          <Text style={{ color: c.textSecondary, fontSize: 12 }}>
                            {b.width} × {b.height} {b.unit} · Qty {b.quantity} · {b.sqft} sq.ft{showMoney && b.cost !== undefined ? ` · ${inr(b.cost)}` : ''}
                          </Text>
                          <Text style={{ color: f ? tone.success : b.hasPhoto ? c.textSecondary : tone.warning, fontSize: 11, fontWeight: '700', marginTop: 2 }}>
                            {f ? (b.hasPhoto ? 'New photo (replaces saved one) · tap to change' : 'Photo added · tap to change') : b.hasPhoto ? 'Saved photo kept · tap to replace' : 'Optional · tap to add photo'}
                          </Text>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </Card>
          );
        })}
      </ScrollView>

      {validation && (
        <View style={[styles.bar, { backgroundColor: c.surface, borderColor: c.border }]}>
          <Text style={{ color: summary.errors ? tone.danger : summary.missing && !finished ? tone.warning : c.text, fontSize: 12, marginBottom: 8 }}>
            {importing || finished
              ? `${importing ? 'Uploading… ' : 'Finished. '}${doneCount} of ${Object.keys(outcomes).length} stores done${failedKeys.length ? `, ${failedKeys.length} failed` : ''}.`
              : summary.errors
              ? 'Fix the Excel errors, then choose the file again.'
              : summary.missing
              ? `${summary.missing} board${summary.missing === 1 ? ' has' : 's have'} no photo. Photos are optional; you can import now.`
              : `Ready: ${summary.stores} store${summary.stores === 1 ? '' : 's'}, ${summary.boards} board${summary.boards === 1 ? '' : 's'}.`}
          </Text>
          {finished ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {failedKeys.length > 0 && <Button label="Retry failed" variant="outline" flex icon={(col) => <RotateCcw size={15} color={col} />} onPress={() => runImport(failedKeys)} />}
              <Button label="Upload another" variant="outline" flex onPress={reset} />
              <Button label="View list" variant="primary" flex onPress={() => navigation?.navigate?.('DirectInstallation')} />
            </View>
          ) : (
            <Button
              label={`${summary.updates ? 'Save' : 'Import'} ${summary.stores} store${summary.stores === 1 ? '' : 's'}`}
              variant="primary"
              loading={importing}
              disabled={!ready}
              icon={(col) => (failedKeys.length ? <XCircle size={16} color={col} /> : <Upload size={16} color={col} />)}
              onPress={() => runImport()}
            />
          )}
        </View>
      )}
    </View>
  );
}

function Stat({ label, value, color }: { label: string; value: React.ReactNode; color: string }) {
  const { theme } = useTheme();
  return (
    <View style={{ minWidth: 90 }}>
      <Text style={{ color: theme.colors.textSecondary, fontSize: 11 }}>{label}</Text>
      <Text style={{ color, fontSize: 18, fontWeight: '800' }}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  board: { flexDirection: 'row', gap: 10, padding: 8, borderWidth: 1, borderRadius: 12, alignItems: 'center' },
  thumb: { width: 56, height: 56, borderRadius: 10 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 12, borderTopWidth: 1 },
});
