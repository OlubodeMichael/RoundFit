import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { AppModal } from '@/components/ui/AppModal';
import { SheetButton, SheetGroup, useSheetColors } from '@/components/ui/sheet-kit';
import { useDataExport } from '@/hooks/use-data-export';

export interface ExportDataModalProps {
  visible: boolean;
  onClose: () => void;
  onExportStarted?: () => void;
  onExportCompleted?: () => void;
  onExportFailed?: (message: string) => void;
}

export function ExportDataModal({
  visible,
  onClose,
  onExportStarted,
  onExportCompleted,
  onExportFailed,
}: ExportDataModalProps) {
  const C = useSheetColors();
  const { phase, errorMessage, startExport, shareExport, reset } = useDataExport();

  useEffect(() => {
    if (!visible) reset();
  }, [visible, reset]);

  useEffect(() => {
    if (phase === 'ready') onExportCompleted?.();
    if (phase === 'error' && errorMessage) onExportFailed?.(errorMessage);
  }, [phase, errorMessage, onExportCompleted, onExportFailed]);

  const busy = phase === 'loading';

  function handleClose() {
    if (!busy) onClose();
  }

  async function handleExport() {
    onExportStarted?.();
    await startExport();
  }

  return (
    <AppModal
      visible={visible}
      onClose={handleClose}
      title="Export data"
      sheetHeight="auto"
    >
      <View style={styles.body}>
        <Text style={[styles.subtitle, { color: C.secondary }]}>
          Download a copy of your RoundFit data.
        </Text>

        <SheetGroup style={styles.panel}>
          <View
            style={[
              styles.iconCircle,
              {
                backgroundColor: phase === 'ready' ? '#34C759' : phase === 'error' ? C.danger : '#0A84FF',
              },
            ]}
          >
            {busy ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Ionicons
                name={phase === 'ready' ? 'checkmark' : phase === 'error' ? 'alert' : 'cloud-download'}
                size={22}
                color="#FFFFFF"
              />
            )}
          </View>
          <Text style={[styles.copy, { color: C.label }]}>
            {busy
              ? 'Preparing your export…'
              : phase === 'ready'
                ? 'Your export is ready. Share or save the JSON file to Files, email, or cloud storage.'
                : phase === 'error'
                  ? errorMessage
                  : 'Includes your profile, food logs, workouts, health and sleep data, weight, check-ins, insights, and cycle history. You can export once per day.'}
          </Text>
        </SheetGroup>
      </View>

      <View style={styles.footer}>
        {phase === 'ready' ? (
          <>
            <SheetButton label="Share export" onPress={() => void shareExport()} />
            <SheetButton label="Done" variant="secondary" onPress={handleClose} />
          </>
        ) : (
          <>
            <SheetButton
              label={phase === 'error' ? 'Try again' : 'Export my data'}
              loading={busy}
              onPress={() => void handleExport()}
            />
            <SheetButton label="Cancel" variant="secondary" onPress={handleClose} disabled={busy} />
          </>
        )}
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: 20, gap: 16, paddingBottom: 16 },
  subtitle: { fontSize: 17, letterSpacing: -0.4, marginTop: -6 },
  panel: { padding: 16, gap: 14, flexDirection: 'row', alignItems: 'center' },
  iconCircle: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, fontSize: 15, lineHeight: 21, letterSpacing: -0.2 },
  footer: { gap: 2, paddingHorizontal: 20 },
});
