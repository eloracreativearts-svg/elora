import React, { useState, useEffect, useRef } from 'react';
import PageSkeleton from '../../components/PageSkeleton';
import { View, Text, ScrollView, TouchableOpacity, Image, Platform, AppState, AppStateStatus, Alert, Linking, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactNativeBlobUtil from 'react-native-blob-util';
import { Camera, CheckCircle2, Trash2, MapPin, Phone, RotateCcw, Ruler, Layers, ImageIcon, ClipboardList, Wrench } from 'lucide-react-native';
import { useTheme } from '../../context/ThemeContext';
import { storeService } from '../../services/storeService';
import Toast from 'react-native-toast-message';
import MeasurementCamera from '../../components/MeasurementCamera';
import CustomModal from '../../components/CustomModal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import imageService from '../../services/imageService';
import { Card, Button, SectionTitle, MiniFact, PhotoTile, PhotoStrip, ImageViewer, tone, alpha, radius, INK } from '../../components/ui';

interface InstallationFormProps {
  route: {
    params: {
      storeId: string;
    };
  };
  navigation: {
    goBack: () => void;
  };
}

export default function InstallationFormScreen({ route, navigation }: InstallationFormProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const { storeId } = route.params;
  const draftKey = `@draft_installation_${storeId}`;

  const [loading, setLoading] = useState(false);
  const [storeData, setStoreData] = useState<any>(null);
  const [storeLoading, setStoreLoading] = useState(true); // form skeleton until the store loads
  const [cameraVisible, setCameraVisible] = useState(false);
  const [currentPhotoIndex, setCurrentPhotoIndex] = useState<number>(0);
  const [currentPhotoType, setCurrentPhotoType] = useState<'before' | 'after' | 'closeup'>('before');
  const [installationPhotos, setInstallationPhotos] = useState<{[key: number]: {before?: string, after?: string, closeup?: string}}>({});
  const [installationPhotoMeta, setInstallationPhotoMeta] = useState<{[key: number]: {before?: {mimeType: string, fileExtension: string}, after?: {mimeType: string, fileExtension: string}, closeup?: {mimeType: string, fileExtension: string}}}>({});
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [modalConfig, setModalConfig] = useState({
    title: '',
    message: '',
    type: 'info' as 'error' | 'success' | 'warning' | 'info',
    buttons: [] as Array<{ text: string; onPress: () => void; style?: 'default' | 'cancel' | 'destructive' }>
  });

  const stateRef = useRef({
    installationPhotos,
    installationPhotoMeta,
  });

  useEffect(() => {
    stateRef.current = {
      installationPhotos,
      installationPhotoMeta,
    };
  }, [installationPhotos, installationPhotoMeta]);

  const saveDraftToStorage = async () => {
    if (!storeId) return;
    try {
      const current = stateRef.current;
      const hasPhotos = Object.values(current.installationPhotos).some(
        b => b && (b.before || b.after || b.closeup)
      );
      if (hasPhotos) {
        const draft = {
          installationPhotos: current.installationPhotos,
          installationPhotoMeta: current.installationPhotoMeta,
          savedAt: Date.now(),
        };
        await AsyncStorage.setItem(draftKey, JSON.stringify(draft));
      }
    } catch (err) {
      console.warn('Failed to save installation draft:', err);
    }
  };

  useEffect(() => {
    loadStoreData();
  }, [storeId]);

  // Auto-save draft on state change with debounce
  useEffect(() => {
    if (!draftLoaded) return;
    const timer = setTimeout(() => {
      saveDraftToStorage();
    }, 1500);
    return () => clearTimeout(timer);
  }, [installationPhotos, installationPhotoMeta, draftLoaded]);

  // Flush-save draft immediately when phone call arrives, phone locks, or app backgrounded
  useEffect(() => {
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'inactive' || nextState === 'background') {
        saveDraftToStorage();
      }
    };
    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => sub.remove();
  }, [storeId]);

  const loadStoreData = async () => {
    try {
      const response = await storeService.getById(storeId);
      const store = response.store;
      setStoreData(store);
      
      // Check for existing saved draft first
      let restoredFromDraft = false;
      try {
        const rawDraft = await AsyncStorage.getItem(draftKey);
        if (rawDraft) {
          const draft = JSON.parse(rawDraft);
          if (draft && draft.installationPhotos && Object.keys(draft.installationPhotos).length > 0) {
            setInstallationPhotos(draft.installationPhotos);
            if (draft.installationPhotoMeta) {
              setInstallationPhotoMeta(draft.installationPhotoMeta);
            }
            restoredFromDraft = true;
            Toast.show({
              type: 'info',
              text1: 'Ongoing Installation Restored',
              text2: 'Your captured installation photos were preserved intact.',
              visibilityTime: 4000,
            });
          }
        }
      } catch (draftErr) {
        console.warn('Draft load error:', draftErr);
      }

      // Initialize installation photos object if not restored from draft
      if (!restoredFromDraft && store?.recce?.reccePhotos) {
        const approvedPhotos = store.recce.reccePhotos.filter(photo => photo.approvalStatus === 'APPROVED');
        const initialPhotos: {[key: number]: {before?: string, after?: string, closeup?: string}} = {};
        approvedPhotos.forEach((_, index: number) => {
          initialPhotos[index] = { before: undefined, after: undefined, closeup: undefined };
        });
        setInstallationPhotos(initialPhotos);
      }

      setDraftLoaded(true);
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: 'Failed to load store details'
      });
      navigation.goBack();
    } finally {
      setStoreLoading(false);
    }
  };

  const showModal = (title: string, message: string, type: 'error' | 'success' | 'warning' | 'info' = 'info', buttons?: Array<{ text: string; onPress: () => void; style?: 'default' | 'cancel' | 'destructive' }>) => {
    setModalConfig({
      title,
      message,
      type,
      buttons: buttons || [{ text: 'OK', onPress: () => setModalVisible(false) }]
    });
    setModalVisible(true);
  };

  // Installation photos are keyed by position among APPROVED boards, but people
  // know boards by their recce number ("Board 7"), so show that number.
  const boardNumberFor = (approvedIdx: number) => {
    const all = storeData?.recce?.reccePhotos || [];
    const approved = all.filter((p: any) => p.approvalStatus === 'APPROVED');
    const idx = all.indexOf(approved[approvedIdx]);
    return idx >= 0 ? idx + 1 : approvedIdx + 1;
  };

  // A board is ready when it has BOTH a Before and an After photo (close-up optional).
  const isBoardReady = (approvedIdx: number) => {
    const b = installationPhotos[approvedIdx] || {};
    return !!b.before && !!b.after;
  };

  const handleSubmit = async () => {
    const approvedReccePhotos = storeData?.recce?.reccePhotos?.filter(photo => photo.approvalStatus === 'APPROVED') || [];
    const reccePhotosCount = approvedReccePhotos.length;
    
    if (reccePhotosCount === 0) {
      showModal(
        'No Approved Photos', 
        'There are no approved recce photos available for installation. Please contact admin.', 
        'error'
      );
      return;
    }
    
    // Every approved board needs a Before AND an After photo (close-up optional).
    const missingPhotos: string[] = [];
    for (let i = 0; i < reccePhotosCount; i++) {
      const b = installationPhotos[i] || {};
      const need = [!b.before && 'Before', !b.after && 'After'].filter(Boolean);
      if (need.length > 0) {
        missingPhotos.push(`Board ${boardNumberFor(i)}: ${need.join(' & ')}`);
      }
    }
    
    if (missingPhotos.length > 0) {
      showModal(
        'Photos still needed', 
        `Each board needs a Before and an After photo.\n\n${missingPhotos.join('\n')}`, 
        'error'
      );
      return;
    }

    showModal(
      'Complete Installation',
      'Are you sure you want to submit the installation as complete?',
      'warning',
      [
        { text: 'Cancel', onPress: () => setModalVisible(false), style: 'cancel' },
        {
          text: 'Submit',
          onPress: async () => {
            setModalVisible(false);
            try {
              setLoading(true);
              
              // Create FormData matching the expected server format
              const formData = new FormData();
              const installationPhotosData: Array<{ 
                reccePhotoIndex: number, 
                photoType: string,
                measurements?: any 
              }> = [];
              let fileIndex = 0;

              // Helper to ensure photo URI is a local file before submission
              const ensureLocalFileUri = async (uri: string): Promise<string> => {
                if (!uri) return uri;
                if (Platform.OS === 'android' && uri.startsWith('content://')) {
                  try {
                    const destPath = `${ReactNativeBlobUtil.fs.dirs.CacheDir}/upload_${Date.now()}_${Math.floor(Math.random() * 10000)}.jpg`;
                    await ReactNativeBlobUtil.fs.cp(uri, destPath);
                    return `file://${destPath}`;
                  } catch (err) {
                    console.warn('Failed to convert content URI before upload:', err);
                    return uri;
                  }
                }
                return uri;
              };

              for (let i = 0; i < reccePhotosCount; i++) {
                const boardPhotos = installationPhotos[i] || {};
                const boardPhotoMeta = installationPhotoMeta[i] || {};
                const approvedReccePhoto = approvedReccePhotos[i];

                // Add each photo type for this approved board
                for (const [photoType, rawPhotoUri] of Object.entries(boardPhotos)) {
                  if (rawPhotoUri) {
                    const photoUri = await ensureLocalFileUri(rawPhotoUri as string);
                    const meta = (boardPhotoMeta as any)[photoType];
                    const mimeType = meta?.mimeType || 'image/jpeg';
                    const fileExtension = meta?.fileExtension || 'jpg';
                    formData.append(`installationPhoto${fileIndex}`, {
                      uri: photoUri,
                      type: mimeType,
                      name: `installation_board${boardNumberFor(i)}_${photoType}.${fileExtension}`,
                    } as any);
                    
                    // Find original index safely
                    const originalIndex = storeData?.recce?.reccePhotos?.findIndex(p => p === approvedReccePhoto) ?? i;
                    
                    installationPhotosData.push({ 
                      reccePhotoIndex: originalIndex, // Original index
                      photoType,
                      measurements: approvedReccePhoto?.measurements || { width: 0, height: 0, unit: 'in' }
                    });
                    fileIndex++;
                  }
                }
              }
              
              // Add metadata
              formData.append('installationPhotosData', JSON.stringify(installationPhotosData));
              formData.append('totalBoards', reccePhotosCount.toString());
              formData.append('completedAt', new Date().toISOString());
              
              // Pre-check total upload size to guarantee staying under Vercel 4.5MB serverless limit
              let totalUploadBytes = 0;
              for (let i = 0; i < reccePhotosCount; i++) {
                const boardPhotos = installationPhotos[i] || {};
                for (const rawUri of Object.values(boardPhotos)) {
                  if (rawUri) {
                    try {
                      const cleanPath = (rawUri as string).replace('file://', '');
                      const stat = await ReactNativeBlobUtil.fs.stat(cleanPath);
                      totalUploadBytes += Number(stat.size) || 0;
                    } catch {
                      // ignore
                    }
                  }
                }
              }

              if (totalUploadBytes > 4.2 * 1024 * 1024) {
                Alert.alert(
                  'Payload Too Large (Server Limit 4.5MB)',
                  `The total size of the photos being submitted is ${(totalUploadBytes / (1024 * 1024)).toFixed(1)}MB, which exceeds the serverless limit of 4.5MB.\n\nThis occurs when high-resolution photos were restored from an older draft.\n\nWould you like to clear the draft photos so you can capture fresh, optimized photos?`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear Draft Photos',
                      style: 'destructive',
                      onPress: async () => {
                        await AsyncStorage.removeItem(draftKey);
                        setInstallationPhotos({});
                        setInstallationPhotoMeta({});
                        Toast.show({
                          type: 'info',
                          text1: 'Draft Photos Cleared',
                          text2: 'Please capture new optimized photos.'
                        });
                      }
                    }
                  ]
                );
                setLoading(false);
                return;
              }

              await storeService.submitInstallation(storeId, formData);

              // Clear saved draft on successful submission
              try {
                await AsyncStorage.removeItem(draftKey);
              } catch (err) {
                // ignore
              }
              
              Toast.show({
                type: 'success',
                text1: 'Installation Complete',
                text2: 'Installation has been submitted successfully'
              });
              
              navigation.goBack();
            } catch (error: any) {
              if (error.response?.status === 413) {
                Alert.alert(
                  '413: Request Entity Too Large',
                  'The server rejected the upload because total photo size exceeded the 4.5MB server limit (caused by older high-res draft photos).\n\nWould you like to clear the draft photos and take new optimized photos?',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Clear Draft Photos',
                      style: 'destructive',
                      onPress: async () => {
                        await AsyncStorage.removeItem(draftKey);
                        setInstallationPhotos({});
                        setInstallationPhotoMeta({});
                        Toast.show({
                          type: 'info',
                          text1: 'Draft Photos Cleared',
                          text2: 'Please capture new lightweight photos.'
                        });
                      }
                    }
                  ]
                );
              } else {
                const serverMsg =
                  error.response?.data?.error ||
                  error.response?.data?.message ||
                  error.message ||
                  'Failed to complete installation';
                Toast.show({
                  type: 'error',
                  text1: 'Submission Failed',
                  text2: typeof serverMsg === 'string' ? serverMsg : JSON.stringify(serverMsg)
                });
              }
            } finally {
              setLoading(false);
            }
          },
          style: 'destructive'
        }
      ]
    );
  };

  const captureInstallationPhoto = (index: number, photoType: 'before' | 'after' | 'closeup') => {
    setCurrentPhotoIndex(index);
    setCurrentPhotoType(photoType);
    setCameraVisible(true);
  };

  const handlePhotoCapture = (photoUri: string, metadata?: {
    hasDrawings?: boolean;
    measurements?: {
      width: number;
      height: number;
      unit: string;
    };
    photoType?: string;
    capturedAt?: string;
    mimeType?: string;
    fileExtension?: string;
    source?: 'camera' | 'gallery';
  }) => {
    setInstallationPhotos(prev => ({
      ...prev,
      [currentPhotoIndex]: {
        ...prev[currentPhotoIndex],
        [currentPhotoType]: photoUri
      }
    }));
    setInstallationPhotoMeta(prev => ({
      ...prev,
      [currentPhotoIndex]: {
        ...prev[currentPhotoIndex],
        [currentPhotoType]: {
          mimeType: metadata?.mimeType || 'image/jpeg',
          fileExtension: metadata?.fileExtension || 'jpg',
        }
      }
    }));
    setCameraVisible(false);
  };

  const handleClearDraft = () => {
    Alert.alert(
      'Clear Saved Draft?',
      'This will remove all temporarily saved installation photos for this store so you can start fresh. Are you sure?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Draft',
          style: 'destructive',
          onPress: async () => {
            try {
              await AsyncStorage.removeItem(draftKey);
              setInstallationPhotos({});
              setInstallationPhotoMeta({});
              Toast.show({
                type: 'info',
                text1: 'Draft Cleared',
                text2: 'Draft installation photos have been reset.'
              });
            } catch (err) {
              console.warn('Failed to clear draft:', err);
            }
          }
        }
      ]
    );
  };

  const handleCameraClose = () => {
    setCameraVisible(false);
  };

  // Get the approved recce photo for camera measurements
  const getCurrentReccePhoto = () => {
    const approvedPhotos = storeData?.recce?.reccePhotos?.filter(photo => photo.approvalStatus === 'APPROVED') || [];
    return approvedPhotos[currentPhotoIndex] || null;
  };

  if (!storeData) {
    // Skeleton while the store loads; if it failed, say so instead of an
    // endless "Loading...".
    if (storeLoading) return <PageSkeleton type="form" />;
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <Text style={{ color: theme.colors.text, fontSize: 16, fontWeight: '800' }}>Couldn't load this store</Text>
        <Text style={{ color: theme.colors.textSecondary, marginTop: 6, textAlign: 'center' }}>Check your connection and open it again.</Text>
      </View>
    );
  }

  const c = theme.colors;
  const approvedReccePhotos = storeData?.recce?.reccePhotos?.filter(photo => photo.approvalStatus === 'APPROVED') || [];
  const initialPhotos: string[] = (storeData?.recce?.initialPhotos || []).filter((p: any) => p && typeof p === 'string');
  const fullUrl = (p: string) => (p.startsWith('http') || p.startsWith('file') ? p : imageService.getFullImageUrl(p));
  const totalBoards = approvedReccePhotos.length;
  const readyBoards = approvedReccePhotos.filter((_: any, i: number) => isBoardReady(i)).length;
  const allReady = totalBoards > 0 && readyBoards === totalBoards;
  const progress = totalBoards > 0 ? readyBoards / totalBoards : 0;
  const hasDraftPhotos = Object.values(installationPhotos).some(b => b && (b.before || b.after || b.closeup));
  const locationLine = [storeData.location?.city, storeData.location?.state].filter(Boolean).join(', ');
  const fmtDate = (d?: string) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
  const mobile: string | undefined = storeData.contact?.mobile;

  // One photo slot (Before / After / Close-up). Empty: dashed tile that opens
  // the camera. Filled: photo that opens full-screen, plus a retake button.
  const renderSlot = (index: number, type: 'before' | 'after' | 'closeup', label: string, required?: boolean) => {
    const uri = (installationPhotos[index] || {})[type];
    if (!uri) {
      return (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => captureInstallationPhoto(index, type)}
          accessibilityRole="button"
          accessibilityLabel={`Take ${label} photo`}
          style={[styles.slot, { borderColor: required ? alpha(c.primary, 0.7) : c.border, backgroundColor: required ? alpha(c.primary, 0.06) : c.surfaceSecondary }]}
        >
          <View style={[styles.slotIcon, { backgroundColor: required ? alpha(c.primary, 0.18) : alpha(c.textSecondary, 0.12) }]}>
            <Camera size={18} color={required ? c.text : c.textSecondary} />
          </View>
          <Text style={{ color: c.text, fontSize: 12, fontWeight: '800', marginTop: 6 }}>{label}</Text>
          <Text style={{ color: c.textTertiary, fontSize: 10, marginTop: 1 }}>{required ? 'Required' : 'Optional'}</Text>
        </TouchableOpacity>
      );
    }
    return (
      <View style={[styles.slot, { borderStyle: 'solid', borderColor: tone.success, padding: 0, overflow: 'hidden', backgroundColor: '#0F172A' }]}>
        <TouchableOpacity activeOpacity={0.9} onPress={() => setSelectedImage(uri)} style={StyleSheet.absoluteFill} accessibilityLabel={`View ${label} photo`}>
          <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
        </TouchableOpacity>
        <View style={styles.slotTag}>
          <CheckCircle2 size={11} color="#FFFFFF" />
          <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '900' }}>{label}</Text>
        </View>
        <TouchableOpacity
          onPress={() => captureInstallationPhoto(index, type)}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          style={styles.retake}
          accessibilityRole="button"
          accessibilityLabel={`Retake ${label} photo`}
        >
          <RotateCcw size={13} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 120 + insets.bottom }}
        showsVerticalScrollIndicator={false}
      >
        {/* ---------- Header: store + progress ---------- */}
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
            <View style={[styles.heroIcon, { backgroundColor: alpha(c.primary, 0.16) }]}>
              <Wrench size={20} color={c.text} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: c.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }} numberOfLines={1}>
                {storeData.storeId || storeData.dealerCode}
              </Text>
              <Text style={{ color: c.text, fontSize: 19, fontWeight: '900' }} numberOfLines={2}>{storeData.storeName || 'Store'}</Text>
              {!!locationLine && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <MapPin size={12} color={c.textSecondary} />
                  <Text style={{ color: c.textSecondary, fontSize: 12, flex: 1 }} numberOfLines={1}>{locationLine}</Text>
                </View>
              )}
            </View>
            {hasDraftPhotos && (
              <Button variant="ghost" color={tone.danger} size="sm" icon={(col) => <Trash2 size={16} color={col} />} onPress={handleClearDraft} />
            )}
          </View>

          <View style={{ marginTop: 16 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8 }}>
              <Text style={{ color: c.text, fontSize: 13, fontWeight: '800' }}>Boards ready</Text>
              <Text style={{ color: allReady ? tone.success : c.textSecondary, fontSize: 13, fontWeight: '900' }}>
                {readyBoards}<Text style={{ color: c.textTertiary, fontWeight: '700' }}> / {totalBoards}</Text>
              </Text>
            </View>
            <View style={[styles.track, { backgroundColor: c.surfaceSecondary }]}>
              <View style={[styles.fill, { width: `${Math.round(progress * 100)}%`, backgroundColor: allReady ? tone.success : c.primary }]} />
            </View>
          </View>
        </Card>

        {/* ---------- Job details ---------- */}
        <Card>
          <SectionTitle icon={<ClipboardList size={16} color={c.textSecondary} />} title="Job details" />
          <MiniFact label="Recce by" value={`${storeData.workflow?.recceAssignedTo?.name || '—'} · ${fmtDate(storeData.workflow?.recceSubmittedAt)}`} />
          <MiniFact label="Installer" value={`${storeData.workflow?.installationAssignedTo?.name || '—'} · ${fmtDate(storeData.workflow?.installationAssignedAt)}`} />
          <MiniFact label="Client / Dealer" value={`${storeData.clientCode || '—'} / ${storeData.dealerCode || '—'}`} />
          {!!storeData.location?.zone && <MiniFact label="Zone" value={storeData.location.zone} />}
          {(storeData.contact?.personName || mobile) && (
            <View style={[styles.contact, { backgroundColor: c.surfaceSecondary }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.textSecondary, fontSize: 11, fontWeight: '700' }}>Store contact</Text>
                <Text style={{ color: c.text, fontSize: 14, fontWeight: '800' }} numberOfLines={1}>
                  {storeData.contact?.personName || '—'}{mobile ? `  ·  ${mobile}` : ''}
                </Text>
              </View>
              {!!mobile && (
                <Button
                  label="Call"
                  variant="soft"
                  color={tone.success}
                  size="sm"
                  icon={(col) => <Phone size={14} color={col} />}
                  onPress={() => Linking.openURL(`tel:${mobile}`)}
                />
              )}
            </View>
          )}
        </Card>

        {/* ---------- Initial store photos ---------- */}
        {initialPhotos.length > 0 && (
          <Card>
            <SectionTitle icon={<ImageIcon size={16} color={c.textSecondary} />} title="Store photos from recce" count={initialPhotos.length} />
            <PhotoStrip>
              {initialPhotos.map((p, i) => (
                <PhotoTile key={i} uri={fullUrl(p)} size={84} onPress={() => setSelectedImage(fullUrl(p))} />
              ))}
            </PhotoStrip>
          </Card>
        )}

        {/* ---------- Boards ---------- */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2, marginTop: 2 }}>
          <Layers size={16} color={c.textSecondary} />
          <Text style={{ color: c.text, fontSize: 16, fontWeight: '900', flex: 1 }}>
            Boards to install <Text style={{ color: c.textSecondary, fontWeight: '700' }}>({totalBoards})</Text>
          </Text>
        </View>

        {totalBoards === 0 ? (
          <Card>
            <Text style={{ color: c.text, fontSize: 15, fontWeight: '800', textAlign: 'center' }}>No approved boards</Text>
            <Text style={{ color: c.textSecondary, fontSize: 13, textAlign: 'center', marginTop: 4 }}>
              None of this store's recce boards are approved yet. Ask an admin to review the recce.
            </Text>
          </Card>
        ) : approvedReccePhotos.map((reccePhoto: any, index: number) => {
          const ready = isBoardReady(index);
          const b = installationPhotos[index] || {};
          const done = [b.before, b.after].filter(Boolean).length;
          const m = reccePhoto?.measurements || {};
          const element = reccePhoto?.elements?.[0]?.elementName;
          return (
            <Card key={index} style={ready ? { borderColor: alpha(tone.success, 0.55) } : undefined}>
              {/* Board header: recce reference + specs + status */}
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <PhotoTile
                  uri={reccePhoto?.photo ? imageService.getFullImageUrl(reccePhoto.photo) : undefined}
                  size={64}
                  label="RECCE"
                  onPress={() => reccePhoto?.photo && setSelectedImage(imageService.getFullImageUrl(reccePhoto.photo))}
                />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ color: c.text, fontSize: 16, fontWeight: '900' }}>Board {boardNumberFor(index)}</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Ruler size={12} color={c.textSecondary} />
                    <Text style={{ color: c.textSecondary, fontSize: 12, fontWeight: '700' }}>
                      {m.width || 0} × {m.height || 0} {m.unit || 'in'}
                    </Text>
                  </View>
                  {!!element && <Text style={{ color: c.textSecondary, fontSize: 12 }} numberOfLines={1}>{element}</Text>}
                </View>
                <View style={[styles.chip, { backgroundColor: alpha(ready ? tone.success : tone.warning, 0.14) }]}>
                  {ready && <CheckCircle2 size={12} color={tone.success} />}
                  <Text style={{ color: ready ? tone.success : tone.warning, fontSize: 11, fontWeight: '900' }}>
                    {ready ? 'Ready' : `${done}/2`}
                  </Text>
                </View>
              </View>

              {/* Photo slots */}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
                {renderSlot(index, 'before', 'Before', true)}
                {renderSlot(index, 'after', 'After', true)}
                {renderSlot(index, 'closeup', 'Close-up')}
              </View>
            </Card>
          );
        })}
      </ScrollView>

      {/* ---------- Sticky action bar ---------- */}
      <View style={[styles.bar, { backgroundColor: c.background, borderTopColor: c.border, paddingBottom: 12 + Math.max(insets.bottom, 4) }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.text, fontSize: 13, fontWeight: '900' }}>
            {allReady ? 'All boards ready' : `${readyBoards} of ${totalBoards} boards ready`}
          </Text>
          <Text style={{ color: c.textSecondary, fontSize: 11, marginTop: 1 }} numberOfLines={1}>
            {allReady ? 'Submit to complete the job' : 'Before + After needed for each board'}
          </Text>
        </View>
        <Button
          label={loading ? 'Submitting…' : 'Complete'}
          variant="solid"
          color={tone.success}
          size="lg"
          loading={loading}
          disabled={!allReady}
          icon={(col) => <CheckCircle2 size={18} color={col} />}
          onPress={handleSubmit}
          style={{ paddingHorizontal: 22 }}
        />
      </View>

      {/* Measurement Camera Modal */}
      <MeasurementCamera
        visible={cameraVisible}
        onClose={handleCameraClose}
        onCapture={handlePhotoCapture}
        width={currentPhotoType === 'before' ? (getCurrentReccePhoto()?.measurements?.width?.toString() || '0') : '0'}
        height={currentPhotoType === 'before' ? (getCurrentReccePhoto()?.measurements?.height?.toString() || '0') : '0'}
        photoType={currentPhotoType === 'before' ? 'front' : currentPhotoType === 'after' ? 'side' : 'closeUp'}
        clientId={currentPhotoType === 'before' ? storeData?.clientId : undefined}
      />

      <ImageViewer uri={selectedImage} onClose={() => setSelectedImage(null)} />

      <CustomModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={modalConfig.title}
        message={modalConfig.message}
        type={modalConfig.type}
        buttons={modalConfig.buttons}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  heroIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  contact: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, marginTop: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999 },
  slot: {
    flex: 1,
    aspectRatio: 0.9,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  slotIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  slotTag: {
    position: 'absolute', left: 6, bottom: 6,
    flexDirection: 'row', alignItems: 'center', gap: 3,
    paddingHorizontal: 6, paddingVertical: 3, borderRadius: 8,
    backgroundColor: 'rgba(16,185,129,0.92)',
  },
  retake: {
    position: 'absolute', top: 6, right: 6,
    width: 26, height: 26, borderRadius: 13,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(15,23,42,0.72)',
  },
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 16, paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
});
