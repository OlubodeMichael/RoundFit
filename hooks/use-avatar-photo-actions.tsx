import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import {
  Alert,
  Animated,
  Image,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import RAnimated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppModal } from '@/components/ui/AppModal';
import { useToast } from '@/components/ui/Toast';
import { usePalette } from '@/lib/log-theme';
import {
  deleteAvatar,
  pickAndUploadAvatar,
  takeAndUploadAvatar,
} from '@/utils/avatar';

// ── Hook ─────────────────────────────────────────────────────────────────────

export interface UseAvatarPhotoActionsOptions {
  avatarUrl:    string | null;
  avatarLetter: string;
  name?:        string;
  /** Called with the new URL after an upload, or null after a remove. */
  onUpdated:    (url: string | null) => void;
}

export interface UseAvatarPhotoActions {
  /** Opens the profile photo sheet. */
  present:   () => void;
  /** True while an upload/remove is in flight (drive the avatar spinner). */
  uploading: boolean;
  /** Render once in the tree: the sheet + full-screen viewer. */
  overlay:   ReactNode;
}

/**
 * Profile photo sheet, docked to the bottom edge and styled like the weigh-in
 * sheet: grey label, large name, black "Choose from library" pill, grey "Take
 * photo" pill, and Remove (with confirmation) when a photo exists. Shared by
 * the Home header avatar and the Profile screen.
 */
export function useAvatarPhotoActions({
  avatarUrl,
  avatarLetter,
  name,
  onUpdated,
}: UseAvatarPhotoActionsOptions): UseAvatarPhotoActions {
  const P = usePalette();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [uploading, setUploading] = useState(false);
  const [viewing,   setViewing]   = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  const close = useCallback(() => setSheetOpen(false), []);

  const runUpload = useCallback(async (upload: () => Promise<string | null>) => {
    try {
      setUploading(true);
      const url = await upload();
      if (!url) return; // user cancelled
      onUpdated(url);
      toast.success('Profile photo updated');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Could not upload photo', msg || 'Please try again.');
    } finally {
      setUploading(false);
    }
  }, [onUpdated, toast]);

  const removePhoto = useCallback(async () => {
    try {
      setUploading(true);
      await deleteAvatar();
      onUpdated(null); // optimistic: clears the UI immediately
      toast.success('Profile photo removed');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      Alert.alert('Could not remove photo', msg || 'Please try again.');
    } finally {
      setUploading(false);
    }
  }, [onUpdated, toast]);

  const confirmRemove = useCallback(() => {
    Alert.alert('Remove profile photo?', 'Your initial will show instead.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => void removePhoto() },
    ]);
  }, [removePhoto]);

  // Close the sheet first, then run, so the picker / viewer isn't covered.
  const closeThen = useCallback((fn: () => void) => {
    void Haptics.selectionAsync();
    setSheetOpen(false);
    setTimeout(fn, 280);
  }, []);

  const present = useCallback(() => {
    if (uploading) return;
    setSheetOpen(true);
  }, [uploading]);

  const hasPhoto = !!avatarUrl;

  // Same plain iOS colours as the weigh-in sheet (components/weight/WeighInSheet).
  const C = P.isDark
    ? {
        bg: '#1C1C1E',
        label: '#FFFFFF',
        secondary: 'rgba(235,235,245,0.6)',
        track: '#2C2C2E',
        ring: 'rgba(255,255,255,0.14)',
        btn: '#FFFFFF',
        btnText: '#000000',
        danger: '#FF453A',
        dangerSoft: 'rgba(255,69,58,0.14)',
      }
    : {
        bg: '#FFFFFF',
        label: '#000000',
        secondary: 'rgba(60,60,67,0.6)',
        track: '#F2F2F7',
        ring: 'rgba(0,0,0,0.08)',
        btn: '#000000',
        btnText: '#FFFFFF',
        danger: '#FF3B30',
        dangerSoft: 'rgba(255,59,48,0.08)',
      };

  const viewPhoto = () => closeThen(() => setViewing(true));

  const body = (
    <View style={s.body}>
      <Reveal index={0}>
        <Text style={[s.eyebrow, { color: C.secondary }]}>Profile photo</Text>
      </Reveal>

      {/* Avatar + name, left-aligned like the weigh-in value */}
      <Reveal index={1} style={s.identity}>
        <Pressable
          onPress={hasPhoto ? viewPhoto : () => closeThen(() => void runUpload(pickAndUploadAvatar))}
          accessibilityRole="button"
          accessibilityLabel={hasPhoto ? 'View photo' : 'Add a photo'}
        >
          {({ pressed }) => (
            <View style={[s.ring, { borderColor: C.ring, opacity: pressed ? 0.85 : 1 }]}>
              {hasPhoto ? (
                <Image source={{ uri: avatarUrl }} style={s.avatar} resizeMode="cover" />
              ) : (
                <LinearGradient
                  colors={['#FB923C', '#F97316', '#EA580C']}
                  start={{ x: 0.1, y: 0 }}
                  end={{ x: 0.9, y: 1 }}
                  style={[s.avatar, s.center]}
                >
                  <Text style={s.letter}>{avatarLetter}</Text>
                </LinearGradient>
              )}
              <View style={[s.badge, { backgroundColor: C.btn, borderColor: C.bg }]}>
                <Ionicons name={hasPhoto ? 'expand' : 'add'} size={hasPhoto ? 11 : 14} color={C.btnText} />
              </View>
            </View>
          )}
        </Pressable>

        <View style={s.identityText}>
          <Text
            style={[s.name, { color: C.label }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {name || 'You'}
          </Text>
          <Text style={[s.caption, { color: C.secondary }]}>
            {hasPhoto ? 'Tap your photo to see it full size' : 'Add a face to your profile'}
          </Text>
        </View>
      </Reveal>

      {/* One primary action, one secondary */}
      <Reveal index={2} style={s.actions}>
        <PressScale
          onPress={() => closeThen(() => void runUpload(pickAndUploadAvatar))}
          label="Choose from library"
          style={[s.cta, { backgroundColor: C.btn }]}
        >
          <Ionicons name="images" size={18} color={C.btnText} />
          <Text style={[s.ctaText, { color: C.btnText }]}>Choose from library</Text>
        </PressScale>

        <PressScale
          onPress={() => closeThen(() => void runUpload(takeAndUploadAvatar))}
          label="Take photo"
          style={[s.cta, { backgroundColor: C.track }]}
        >
          <Ionicons name="camera" size={18} color={C.label} />
          <Text style={[s.ctaText, { color: C.label }]}>Take photo</Text>
        </PressScale>
      </Reveal>

      {/* Destructive, set apart and quieter */}
      {hasPhoto && (
        <Reveal index={3}>
          <PressScale
            onPress={() => closeThen(confirmRemove)}
            label="Remove photo"
            style={[s.remove, { backgroundColor: C.dangerSoft }]}
          >
            <Ionicons name="trash-outline" size={16} color={C.danger} />
            <Text style={[s.removeText, { color: C.danger }]}>Remove photo</Text>
          </PressScale>
        </Reveal>
      )}
    </View>
  );

  const overlay = (
    <>
      <AppModal visible={sheetOpen} onClose={close} sheetHeight="auto" docked>
        {body}
      </AppModal>

      {/* Full-screen viewer */}
      <Modal
        visible={viewing}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setViewing(false)}
      >
        <StatusBar hidden />
        <View style={s.viewerBg}>
          <TouchableOpacity
            style={[s.viewerClose, { top: insets.top + 12 }]}
            onPress={() => setViewing(false)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Close photo"
          >
            <View style={s.viewerCloseCircle}>
              <Ionicons name="close" size={20} color="#FFF" />
            </View>
          </TouchableOpacity>
          {avatarUrl && (
            <Image source={{ uri: avatarUrl }} style={s.viewerImage} resizeMode="contain" />
          )}
        </View>
      </Modal>
    </>
  );

  return { present, uploading, overlay };
}

// ── Pieces ───────────────────────────────────────────────────────────────────

/** Rows fade up one after another (40ms apart) as the sheet opens. Reduce Motion skips it. */
function Reveal({
  index,
  style,
  children,
}: {
  index: number;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  return (
    <RAnimated.View
      entering={FadeInDown.duration(320).delay(80 + index * 40).reduceMotion(ReduceMotion.System)}
      style={style}
    >
      {children}
    </RAnimated.View>
  );
}

/** Pill button that springs down on press and back on release. */
function PressScale({
  onPress,
  label,
  style,
  children,
}: {
  onPress: () => void;
  label: string;
  style: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) =>
    Animated.spring(scale, {
      toValue: v,
      damping: 18,
      stiffness: 380,
      mass: 0.6,
      useNativeDriver: true,
    }).start();
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => to(0.97)}
      onPressOut={() => to(1)}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>{children}</Animated.View>
    </Pressable>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────

const AVATAR = 76;

const s = StyleSheet.create({
  body: {
    paddingHorizontal: 22,
    paddingTop: 4,
    paddingBottom: 12,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  eyebrow: { fontSize: 15, fontWeight: '500' },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    marginTop: 14,
  },
  // Hairline ring with a gap around the avatar.
  ring: {
    padding: 3,
    borderRadius: AVATAR / 2 + 4,
    borderWidth: 1,
  },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    overflow: 'hidden',
  },
  letter: { fontSize: 32, fontWeight: '700', letterSpacing: -0.5, color: '#FFF' },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identityText: { flex: 1 },
  name: { fontSize: 30, fontWeight: '600', letterSpacing: -0.9 },
  caption: { fontSize: 15, marginTop: 2 },
  actions: { marginTop: 28, gap: 10 },
  cta: {
    height: 56,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: { fontSize: 17, fontWeight: '700', letterSpacing: -0.2 },
  remove: {
    marginTop: 20,
    height: 48,
    borderRadius: 24,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  removeText: { fontSize: 16, fontWeight: '600' },

  viewerBg: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerClose: {
    position: 'absolute',
    right: 20,
    zIndex: 10,
  },
  viewerCloseCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerImage: {
    width: '100%',
    height: '80%',
  },
});
