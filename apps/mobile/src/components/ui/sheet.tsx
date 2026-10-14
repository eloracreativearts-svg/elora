import React from 'react';
import { View, Text, TouchableOpacity, Modal, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets, SafeAreaProvider } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { radius, alpha } from './tokens';
import { ModalToast } from './toast';
import { Button } from './primitives';

// ---------------------------------------------------------------------------
// BottomSheet — the shared modal used for forms (Add Store, Add User…),
// filter panels and pickers (Assign user). Header + scrollable body + sticky
// footer, so long forms never push the action buttons off screen.
// ---------------------------------------------------------------------------
export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  icon,
  children,
  footer,
  scroll = true,
  maxHeight = '92%',
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  maxHeight?: `${number}%` | number;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();

  // No statusBarTranslucent on the Modal: on Android it also let the sheet draw
  // behind the navigation bar, so the footer (Assign / Cancel…) ended up under
  // the system buttons while insets.bottom read 0 inside the Modal.
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* Own provider: a Modal is a separate native window, so insets from the
          app's provider don't describe it. This measures the Modal itself. */}
      <SafeAreaProvider>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.backdropWrap}>
          <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />
          <View style={[styles.sheet, { backgroundColor: c.background, maxHeight }]}>
            <View style={[styles.handle, { backgroundColor: c.border }]} />

            <View style={[styles.header, { borderBottomColor: c.border }]}>
              {icon ? <View style={[styles.headerIcon, { backgroundColor: alpha(c.primary, 0.16) }]}>{icon}</View> : null}
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.text, fontSize: 18, fontWeight: '900' }} numberOfLines={1}>{title}</Text>
                {subtitle ? <Text style={{ color: c.textSecondary, fontSize: 12, marginTop: 2 }} numberOfLines={2}>{subtitle}</Text> : null}
              </View>
              <TouchableOpacity onPress={onClose} style={[styles.close, { backgroundColor: c.surfaceSecondary }]} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <X size={18} color={c.text} />
              </TouchableOpacity>
            </View>

            {scroll ? (
              <ScrollView
                style={{ flexShrink: 1 }}
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
              >
                {children}
              </ScrollView>
            ) : (
              <View style={[styles.body, { flexShrink: 1 }]}>{children}</View>
            )}

            <SheetFooter footer={footer} />
          </View>
        </View>
      </KeyboardAvoidingView>
      <ModalToast />
      </SafeAreaProvider>
    </Modal>
  );
}

// Footer that reads insets from the Modal's own SafeAreaProvider, so the
// buttons always sit above the Android navigation bar / iOS home indicator.
function SheetFooter({ footer }: { footer?: React.ReactNode }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, Platform.OS === 'android' ? 8 : 0);
  if (!footer) return <View style={{ height: bottom + 8 }} />;
  return (
    <View style={[styles.footer, { borderTopColor: c.border, paddingBottom: 14 + bottom, backgroundColor: c.background }]}>
      {footer}
    </View>
  );
}

// ---------------------------------------------------------------------------
// ConfirmDialog — centred destructive/confirm prompt.
// ---------------------------------------------------------------------------
export function ConfirmDialog({
  visible,
  title,
  message,
  icon,
  tone = '#EF4444',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message?: string;
  icon?: React.ReactNode;
  tone?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<unknown>;
  onCancel: () => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;
  // Busy while an async onConfirm runs: confirm shows the skeleton state,
  // cancel / back are locked so the dialog can't be dismissed mid-action.
  const [busy, setBusy] = React.useState(false);
  const handleConfirm = async () => {
    if (busy) return;
    const r = onConfirm();
    if (r && typeof (r as any).then === 'function') {
      setBusy(true);
      try { await r; } catch {} finally { setBusy(false); }
    }
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={busy ? () => {} : onCancel}>
      <View style={styles.dialogWrap}>
        <View style={[styles.dialog, { backgroundColor: c.background }]}>
          {icon ? <View style={[styles.dialogIcon, { backgroundColor: alpha(tone, 0.12) }]}>{icon}</View> : null}
          <Text style={{ fontSize: 19, fontWeight: '900', color: c.text, textAlign: 'center' }}>{title}</Text>
          {message ? <Text style={{ fontSize: 14, color: c.textSecondary, textAlign: 'center', lineHeight: 20, marginTop: 8 }}>{message}</Text> : null}
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 22 }}>
            <Button label={cancelLabel} variant="outline" size="lg" flex disabled={busy} onPress={onCancel} />
            <Button label={confirmLabel} variant="solid" color={tone} size="lg" flex loading={busy} onPress={handleConfirm} />
          </View>
        </View>
      </View>
      <ModalToast />
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdropWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15,23,42,0.55)' },
  sheet: { borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden' },
  handle: { width: 42, height: 5, borderRadius: 3, alignSelf: 'center', marginTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 12, paddingBottom: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  headerIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  close: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 18, gap: 18 },
  footer: { flexDirection: 'row', gap: 10, paddingHorizontal: 18, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  dialogWrap: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  dialog: { borderRadius: radius.xl + 4, padding: 24, width: '100%', maxWidth: 400, alignItems: 'stretch' },
  dialogIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 14 },
  dialogBtn: { flex: 1, height: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
