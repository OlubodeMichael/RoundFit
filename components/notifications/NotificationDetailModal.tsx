import Ionicons from '@expo/vector-icons/Ionicons';
import { StyleSheet, Text, View } from 'react-native';

import {
  formatInboxTimestamp,
  metaForNotificationScreen,
} from '@/components/notifications/notification-inbox-meta';
import type { SettingsPalette } from '@/components/profile/settings-ui';
import { SheetButton, sheetColors } from '@/components/ui/sheet-kit';
import { AppModal } from '@/components/ui/AppModal';
import type { InboxNotification } from '@/types/notification-inbox';
import { ctaLabelForInboxNotification, resolveInboxNotificationScreen } from '@/utils/notification-routes';

interface NotificationDetailModalProps {
  item: InboxNotification | null;
  visible: boolean;
  P: SettingsPalette;
  onClose: () => void;
  onAction?: () => void;
}

const EMPTY_BODY = 'No additional details were included with this notification.';

export function NotificationDetailModal({
  item,
  visible,
  P,
  onClose,
  onAction,
}: NotificationDetailModalProps) {
  if (!item) return null;

  const C = sheetColors(P.isDark);
  const screen = resolveInboxNotificationScreen(item);
  const meta = metaForNotificationScreen(screen);
  // Single app accent rather than a colour per notification type.
  const iconColor = C.accent;
  const ctaLabel = ctaLabelForInboxNotification(item);
  const hasAction = ctaLabel != null && onAction != null;
  const bodyText = item.body?.trim() || EMPTY_BODY;

  return (
    <AppModal
      visible={visible}
      onClose={onClose}
      sheetHeight="auto"
      openAnimation="spring"
      dismissGestureArea="sheet"
    >
      <View style={s.content}>
        {/* Hero: what kind of message this is, at a glance */}
        <View style={[s.halo, { backgroundColor: `${iconColor}1F` }]}>
          <View style={[s.iconWrap, { backgroundColor: iconColor }]}>
            <Ionicons name={meta.icon} size={30} color="#FFFFFF" />
          </View>
        </View>

        <View style={[s.metaPill, { backgroundColor: C.track }]}>
          <Text style={[s.metaKind, { color: iconColor }]}>{meta.label}</Text>
          <View style={[s.metaDot, { backgroundColor: C.tertiary }]} />
          <Text style={[s.metaTime, { color: C.secondary }]}>{formatInboxTimestamp(item.receivedAt)}</Text>
        </View>

        <Text style={[s.title, { color: C.label }]}>{item.title}</Text>
        <Text style={[s.body, { color: C.secondary }]}>{bodyText}</Text>
      </View>

      <View style={s.footer}>
        {hasAction ? (
          <>
            <SheetButton label={ctaLabel} onPress={onAction} />
            <SheetButton label="Not now" variant="secondary" onPress={onClose} />
          </>
        ) : (
          <SheetButton label="Got it" onPress={onClose} />
        )}
      </View>
    </AppModal>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 24, alignItems: 'center' },
  halo: { width: 96, height: 96, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  iconWrap: { width: 68, height: 68, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 28,
    paddingHorizontal: 12,
    borderRadius: 14,
    marginTop: 16,
  },
  metaKind: { fontSize: 13, fontWeight: '700' },
  metaDot: { width: 3, height: 3, borderRadius: 1.5 },
  metaTime: { fontSize: 13, fontWeight: '500' },
  title: { fontSize: 24, fontWeight: '800', letterSpacing: -0.6, textAlign: 'center', marginTop: 12 },
  body: { fontSize: 17, lineHeight: 24, letterSpacing: -0.3, textAlign: 'center', marginTop: 8 },
  footer: { paddingHorizontal: 20, paddingTop: 24, gap: 2 },
});
