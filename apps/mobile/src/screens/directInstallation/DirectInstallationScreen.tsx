import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, FlatList, RefreshControl, TouchableOpacity, StyleSheet } from 'react-native';
import { ArrowRightLeft, ChevronDown, Download, FileSpreadsheet, FileText, ImageOff, ImagePlus, Upload, Zap } from 'lucide-react-native';
import Toast from 'react-native-toast-message';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { usePermissions } from '../../hooks/usePermissions';
import imageService from '../../services/imageService';
import { modernDownloadService } from '../../services/modernDownloadService';
import { directInstallationService, photoUploadError } from '../../services/directInstallationService';
import { isAdminRole } from '../../utils/roles';
import { pickOnePhoto } from '../../utils/pickPhoto';
import { TransferSheet, canTransfer } from '../../components/TransferSheet';
import PageSkeleton from '../../components/PageSkeleton';
import {
  Card,
  Checkbox,
  StatusBadge,
  Button,
  Chip,
  ScreenHeader,
  SearchBar,
  ActiveFilters,
  SelectionBar,
  Pagination,
  EmptyState,
  BottomSheet,
  FormSection,
  MetaGrid,
  PhotoTile,
  ImageViewer,
  tone,
  alpha,
} from '../../components/ui';

type Board = {
  index: number;
  boardNo: string;
  photo: string;
  elementName: string;
  width: number;
  height: number;
  unit: string;
  quantity: number;
  sqft: number;
  remark: string;
  installedPhotos: number;
  rate?: number;
  cost?: number;
};
type DIStore = {
  _id: string;
  storeId: string;
  dealerCode: string;
  storeName: string;
  clientCode: string;
  clientName: string;
  location?: { city?: string; state?: string };
  currentStatus: string;
  installer: { _id: string; name: string } | null;
  createdAt: string;
  boards: Board[];
  boardCount: number;
  photosMissing: number;
  totalSqft: number;
  totalCost?: number;
};
type Options = { clientCodes: string[]; cities: string[]; states: string[]; installers: Array<{ _id: string; name: string }> };

const STATUSES = [
  { key: '', label: 'All' },
  { key: 'INSTALLATION_ASSIGNED', label: 'To install' },
  { key: 'INSTALLATION_SUBMITTED', label: 'Installed' },
  { key: 'COMPLETED', label: 'Completed' },
  { key: 'INSTALLATION_REJECTED', label: 'Rejected' },
];

const inr = (v?: number) => (v === undefined || v === null ? '—' : `₹${Math.round(v).toLocaleString('en-IN')}`);
const shortDate = (d?: string) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const today = () => new Date().toISOString().split('T')[0];

export default function DirectInstallationScreen({ navigation }: { navigation?: { navigate: (screen: string, params?: any) => void } } = {}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const { user } = useAuth();
  const { hasPermission } = usePermissions();
  const showMoney = isAdminRole(user);
  const canUpload = hasPermission('stores', 'create');
  const canEdit = hasPermission('stores', 'edit');

  const [stores, setStores] = useState<DIStore[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [options, setOptions] = useState<Options>({ clientCodes: [], cities: [], states: [], installers: [] });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [viewer, setViewer] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [client, setClient] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [installerId, setInstallerId] = useState('');
  const [photosMissing, setPhotosMissing] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);

  // Selection, reports, templates, transfer, photo upload
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [reportFor, setReportFor] = useState<{ ids: string[]; label: string; dealerCode?: string } | null>(null);
  const [reportBusy, setReportBusy] = useState('');
  const [templateOpen, setTemplateOpen] = useState(false);
  const [templateBusy, setTemplateBusy] = useState('');
  const [transferList, setTransferList] = useState<any[] | null>(null);
  const [photoBusy, setPhotoBusy] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    directInstallationService.filters().then(setOptions).catch(() => {});
  }, []);

  const params = useMemo(() => {
    const p: Record<string, string> = {};
    if (search) p.search = search;
    if (status) p.status = status;
    if (client) p.clientCode = client;
    if (city) p.city = city;
    if (stateName) p.state = stateName;
    if (installerId) p.installer = installerId;
    if (photosMissing) p.photos = 'missing';
    return p;
  }, [search, status, client, city, stateName, installerId, photosMissing]);

  useEffect(() => setPage(1), [params]);

  const fetchStores = useCallback(async () => {
    try {
      const data = await directInstallationService.list({ ...params, page, limit: 20 });
      setStores(data.stores || []);
      setCounts(data.statusCounts || {});
      setPages(data.pagination?.pages || 1);
      setTotal(data.pagination?.total || 0);
    } catch (e: any) {
      Toast.show({ type: 'error', text1: e?.response?.data?.message || 'Failed to load direct installations' });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [params, page]);

  useEffect(() => {
    fetchStores();
  }, [fetchStores]);

  const handleExport = async () => {
    try {
      const blob = await directInstallationService.exportExcel(params);
      await modernDownloadService.downloadExcel({ blob, filename: `Direct_Installation_${today()}` });
    } catch {
      Toast.show({ type: 'error', text1: 'Export failed' });
    }
  };

  const downloadTemplate = async (prefill: boolean) => {
    setTemplateBusy(prefill ? 'data' : 'blank');
    try {
      const blob = await directInstallationService.template(prefill, prefill ? params : {});
      await modernDownloadService.downloadExcel({ blob, filename: prefill ? `Direct_Installation_Data_${today()}` : 'Direct_Installation_Template' });
      setTemplateOpen(false);
    } catch {
      Toast.show({ type: 'error', text1: 'Could not download the template' });
    } finally {
      setTemplateBusy('');
    }
  };

  const downloadReport = async (type: 'recce' | 'installation', format: 'ppt' | 'pdf') => {
    if (!reportFor) return;
    setReportBusy(`${type}-${format}`);
    try {
      const blob = await directInstallationService.report(reportFor.ids, type, format);
      const name = reportFor.ids.length === 1 ? `${type === 'recce' ? 'Recce' : 'Installation'}_${reportFor.dealerCode || reportFor.ids[0]}` : `Direct_Installation_${type === 'recce' ? 'Recce' : 'Installation'}_${reportFor.ids.length}_Stores_${today()}`;
      await modernDownloadService.downloadFile({ blob, filename: `${name}.${format === 'ppt' ? 'pptx' : 'pdf'}` });
      setReportFor(null);
    } catch {
      Toast.show({ type: 'error', text1: `Failed to download ${format.toUpperCase()}` });
    } finally {
      setReportBusy('');
    }
  };

  const addPhoto = async (st: DIStore, b: Board) => {
    const photo = await pickOnePhoto(`Board ${b.boardNo} recce photo`);
    if (!photo) return;
    setPhotoBusy(`${st._id}:${b.index}`);
    try {
      const data = await directInstallationService.uploadBoardPhoto(st._id, b.index, photo);
      setStores((prev) =>
        prev.map((x) =>
          x._id !== st._id
            ? x
            : { ...x, boards: x.boards.map((y) => (y.index === b.index ? { ...y, photo: data.photo } : y)), photosMissing: x.boards.filter((y) => (y.index === b.index ? false : !y.photo)).length }
        )
      );
      Toast.show({ type: 'success', text1: `Photo saved for board ${b.boardNo}` });
    } catch (e: any) {
      Toast.show({ type: 'error', text1: 'Photo upload failed', text2: photoUploadError(e) });
    } finally {
      setPhotoBusy('');
    }
  };

  const asTransferStore = (st: DIStore) => ({ _id: st._id, storeName: st.storeName, dealerCode: st.dealerCode, currentStatus: st.currentStatus, workflow: { installationAssignedTo: st.installer } });
  const movableSelected = stores.filter((st) => selected.has(st._id)).map(asTransferStore).filter((st) => canTransfer(st, 'INSTALLATION'));

  const installerName = options.installers.find((u) => u._id === installerId)?.name;
  const activeChips = [
    client && { key: 'client', label: `Client: ${client}`, onRemove: () => setClient('') },
    stateName && { key: 'state', label: `State: ${stateName}`, onRemove: () => setStateName('') },
    city && { key: 'city', label: `City: ${city}`, onRemove: () => setCity('') },
    installerId && { key: 'installer', label: `Installer: ${installerName || '—'}`, onRemove: () => setInstallerId('') },
    photosMissing && { key: 'photos', label: 'Photos missing', onRemove: () => setPhotosMissing(false) },
  ].filter(Boolean) as Array<{ key: string; label: string; onRemove: () => void }>;
  const clearFilters = () => {
    setClient('');
    setStateName('');
    setCity('');
    setInstallerId('');
    setPhotosMissing(false);
  };

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const toggleSelect = (id: string) =>
    setSelected((prev) => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  const allCount = Object.values(counts).reduce((a, b) => a + b, 0);

  const renderStore = ({ item }: { item: DIStore }) => {
    const open = expanded.has(item._id);
    const isSel = selected.has(item._id);
    return (
      <Card onPress={() => navigation?.navigate?.('StoreDetail', { storeId: item._id })} selected={isSel} style={{ marginBottom: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <Checkbox checked={isSel} onPress={() => toggleSelect(item._id)} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: c.text, fontSize: 16, fontWeight: '800' }} numberOfLines={1}>
              {item.storeName || 'Unnamed store'}
            </Text>
            <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
              {item.dealerCode} · {item.clientName || item.clientCode}
            </Text>
            <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }} numberOfLines={1}>
              {[item.location?.city, item.location?.state].filter(Boolean).join(', ') || '—'}
            </Text>
          </View>
          <StatusBadge status={item.currentStatus} size="sm" />
        </View>

        <View style={{ marginTop: 10 }}>
          <MetaGrid
            items={[
              { label: 'Boards', value: String(item.boardCount) },
              { label: 'Sq.ft', value: String(item.totalSqft) },
              { label: 'Installer', value: item.installer?.name || '—' },
              showMoney && { label: 'Cost', value: inr(item.totalCost) },
            ]}
          />
        </View>

        {item.photosMissing > 0 && (
          <View style={[styles.pill, { backgroundColor: alpha(tone.warning, 0.14), alignSelf: 'flex-start', marginTop: 10 }]}>
            <ImageOff size={12} color={tone.warning} />
            <Text style={{ color: tone.warning, fontSize: 11, fontWeight: '800' }}>
              {item.photosMissing} recce photo{item.photosMissing === 1 ? '' : 's'} missing
            </Text>
          </View>
        )}

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 10, gap: 8 }}>
          <Button label="PPT / PDF" variant="outline" size="sm" icon={(col) => <FileText size={14} color={col} />} onPress={() => setReportFor({ ids: [item._id], label: item.storeName || item.dealerCode, dealerCode: item.dealerCode })} />
          {canEdit && showMoney && canTransfer(asTransferStore(item), 'INSTALLATION') && (
            <Button label="Transfer" variant="soft" color={tone.warning} size="sm" icon={(col) => <ArrowRightLeft size={14} color={col} />} onPress={() => setTransferList([asTransferStore(item)])} />
          )}
          <View style={{ flex: 1 }} />
          <TouchableOpacity onPress={() => toggle(item._id)} style={styles.toggle} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={{ color: c.text, fontSize: 12, fontWeight: '700' }}>{open ? 'Hide boards' : 'Boards'}</Text>
            <ChevronDown size={14} color={c.text} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
          </TouchableOpacity>
        </View>

        {open && (
          <View style={{ marginTop: 10, gap: 10 }}>
            {item.boards.map((b) => {
              const uri = b.photo ? imageService.getFullImageUrl(b.photo) : undefined;
              const busy = photoBusy === `${item._id}:${b.index}`;
              return (
                <View key={b.index} style={[styles.board, { borderColor: c.border, backgroundColor: c.background }]}>
                  <PhotoTile uri={uri} size={84} label={`B${b.boardNo}`} onPress={uri ? () => setViewer(uri) : undefined} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: c.text, fontWeight: '800', fontSize: 13 }} numberOfLines={1}>
                      Board {b.boardNo} · {b.elementName || '—'}
                    </Text>
                    <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }}>
                      {b.width} × {b.height} {b.unit} · Qty {b.quantity} · {b.sqft} sq.ft
                    </Text>
                    {showMoney && b.rate !== undefined && (
                      <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }}>
                        {inr(b.rate)}/sq.ft · {inr(b.cost)}
                      </Text>
                    )}
                    {b.remark ? <Text style={{ color: c.textSecondary, fontSize: 11, marginTop: 2 }}>{b.remark}</Text> : null}
                    <Text style={{ color: c.textSecondary, fontSize: 11, marginTop: 2 }}>
                      {b.installedPhotos > 0 ? `${b.installedPhotos} installation photo${b.installedPhotos === 1 ? '' : 's'}` : 'Not installed yet'}
                    </Text>
                    {canEdit && (
                      <TouchableOpacity onPress={() => addPhoto(item, b)} disabled={busy} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 }}>
                        <ImagePlus size={13} color={b.photo ? c.text : tone.warning} />
                        <Text style={{ color: b.photo ? c.text : tone.warning, fontSize: 12, fontWeight: '800' }}>{busy ? 'Uploading…' : b.photo ? 'Replace photo' : 'Add recce photo'}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </Card>
    );
  };

  if (loading) return <PageSkeleton />;

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <FlatList
        data={stores}
        keyExtractor={(s) => s._id}
        renderItem={renderStore}
        contentContainerStyle={{ padding: 16, paddingBottom: selected.size ? 110 : 40 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchStores(); }} />}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 12 }}>
            <ScreenHeader
              title="Direct Installation"
              subtitle="Recce done outside the app, boards pre-approved"
              count={total}
              actions={
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button variant="soft" color={tone.success} size="sm" icon={(col) => <Download size={15} color={col} />} onPress={handleExport} />
                  {canUpload && <Button variant="soft" color={tone.info} size="sm" icon={(col) => <FileSpreadsheet size={15} color={col} />} onPress={() => setTemplateOpen(true)} />}
                  {canUpload && <Button variant="primary" size="sm" icon={(col) => <Upload size={15} color={col} />} onPress={() => navigation?.navigate?.('DirectInstallationUpload')} />}
                </View>
              }
            />
            <SearchBar value={searchInput} onChangeText={setSearchInput} placeholder="Search store, dealer code, city…" onFilterPress={() => setFilterOpen(true)} activeFilters={activeChips.length} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {STATUSES.map((s) => (
                <Chip key={s.key || 'all'} label={s.label} count={s.key ? counts[s.key] || 0 : allCount} active={status === s.key} onPress={() => setStatus(s.key)} />
              ))}
            </View>
            {activeChips.length > 0 && <ActiveFilters items={activeChips} onClearAll={clearFilters} />}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            icon={<Zap size={28} color={c.textSecondary} />}
            title={activeChips.length || search || status ? 'Nothing matches these filters' : 'No direct installations yet'}
            message={activeChips.length || search || status ? 'Try removing a filter.' : 'Use Bulk upload (Excel + photos), or ⚡ Direct install on a new store.'}
          />
        }
        ListFooterComponent={<Pagination page={page} totalPages={pages} total={total} noun="stores" onPrev={() => setPage((p) => Math.max(1, p - 1))} onNext={() => setPage((p) => Math.min(pages, p + 1))} />}
      />

      {selected.size > 0 && (
        <SelectionBar count={selected.size} noun="store" onClear={() => setSelected(new Set())}>
          <Button label="PPT / PDF" variant="solid" color={tone.warning} size="sm" icon={(col) => <FileText size={14} color={col} />} onPress={() => setReportFor({ ids: Array.from(selected), label: `${selected.size} selected stores` })} />
          {canEdit && showMoney && movableSelected.length > 0 && (
            <Button label={`Transfer (${movableSelected.length})`} variant="primary" size="sm" icon={(col) => <ArrowRightLeft size={14} color={col} />} onPress={() => setTransferList(movableSelected)} />
          )}
        </SelectionBar>
      )}

      {/* Filters */}
      <BottomSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Filters"
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button label="Reset" variant="outline" flex onPress={clearFilters} />
            <Button label="Done" variant="primary" flex onPress={() => setFilterOpen(false)} />
          </View>
        }
      >
        {[
          { title: 'Client', values: options.clientCodes.map((v) => ({ v, l: v })), value: client, set: setClient },
          { title: 'State', values: options.states.map((v) => ({ v, l: v })), value: stateName, set: setStateName },
          { title: 'City', values: options.cities.map((v) => ({ v, l: v })), value: city, set: setCity },
          { title: 'Installer', values: options.installers.map((u) => ({ v: u._id, l: u.name })), value: installerId, set: setInstallerId },
        ].map((g, i) => (
          <FormSection key={g.title} step={i + 1} title={g.title}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {g.values.length === 0 ? (
                <Text style={{ color: c.textSecondary, fontSize: 12 }}>None yet</Text>
              ) : (
                g.values.map((o) => <Chip key={o.v} label={o.l} active={g.value === o.v} onPress={() => g.set(g.value === o.v ? '' : o.v)} />)
              )}
            </View>
          </FormSection>
        ))}
        <FormSection step={5} title="Recce photos">
          <Chip label="Only stores with missing photos" active={photosMissing} color={tone.warning} onPress={() => setPhotosMissing(!photosMissing)} />
        </FormSection>
      </BottomSheet>

      {/* PPT / PDF */}
      <BottomSheet visible={!!reportFor} onClose={() => !reportBusy && setReportFor(null)} title="Download report" subtitle={reportFor?.label} icon={<FileText size={18} color={c.text} />}>
        {(['recce', 'installation'] as const).map((type) => (
          <FormSection key={type} title={type === 'recce' ? 'Recce report' : 'Installation report'} description={type === 'recce' ? 'Boards with recce photos, sizes and elements' : 'Boards with the installed photos'}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {(['ppt', 'pdf'] as const).map((f) => (
                <Button
                  key={f}
                  label={f === 'ppt' ? 'PowerPoint' : 'PDF'}
                  variant="outline"
                  color={f === 'ppt' ? tone.warning : tone.danger}
                  flex
                  loading={reportBusy === `${type}-${f}`}
                  disabled={!!reportBusy}
                  icon={(col) => <FileText size={15} color={col} />}
                  onPress={() => downloadReport(type, f)}
                />
              ))}
            </View>
          </FormSection>
        ))}
      </BottomSheet>

      {/* Templates */}
      <BottomSheet visible={templateOpen} onClose={() => !templateBusy && setTemplateOpen(false)} title="Excel template" icon={<FileSpreadsheet size={18} color={c.text} />}>
        <FormSection title="Blank template" description="For new stores. Lists your clients, their elements and installer names.">
          <Button label="Download blank" variant="outline" loading={templateBusy === 'blank'} disabled={!!templateBusy} onPress={() => downloadTemplate(false)} />
        </FormSection>
        <FormSection title="With existing data" description="Stores in the current filters, filled in. Red cells still need filling; upload it back to update.">
          <Button label="Download with data" variant="primary" loading={templateBusy === 'data'} disabled={!!templateBusy} onPress={() => downloadTemplate(true)} />
        </FormSection>
      </BottomSheet>

      <TransferSheet
        visible={!!transferList}
        onClose={() => setTransferList(null)}
        stage="INSTALLATION"
        stores={transferList || []}
        onDone={() => {
          setSelected(new Set());
          fetchStores();
        }}
      />
      <ImageViewer uri={viewer} onClose={() => setViewer(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  board: { flexDirection: 'row', gap: 10, padding: 8, borderWidth: 1, borderRadius: 12, alignItems: 'center' },
});
