import { useRouter } from 'expo-router';
import {
  Award,
  Bell,
  BookOpen,
  Camera,
  ClipboardCheck,
  CreditCard,
  FileText,
  Flower2,
  HeartPulse,
  HelpCircle,
  LogOut,
  PanelsTopLeft,
  Sparkles,
  Shield,
  ShieldCheck,
  Sun,
  Trash2,
  UserCog,
  Layers,
} from 'lucide-react-native';
import * as WebBrowser from 'expo-web-browser';
import { usePostHog } from 'posthog-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CheckinModal } from '@/components/checkin/CheckinModal';
import { DEV_PREVIEW_IMAGE, PhotoAnalysisModal } from '@/components/log/PhotoAnalysisModal';
import { DeleteAccountModal } from '@/components/profile/DeleteAccountModal';
import {
  ProfileDivider,
  ProfileGroup,
  ProfileHeader,
  ProfileRow,
  ProfileUserCard,
} from '@/components/profile/profile-ui';
import { useSettingsPalette } from '@/components/profile/settings-ui';
import { useAuth } from '@/hooks/use-auth';
import { useAvatarPhotoActions } from '@/hooks/use-avatar-photo-actions';
import { useProfile } from '@/hooks/use-profile';
import { useTheme } from '@/hooks/use-theme';
import { CYCLE_ENABLED } from '@/constants/features';
import { TourTarget } from '@/components/tour/TourTarget';

const PRIVACY_URL = 'https://roundfit.co/privacy';
const TERMS_URL   = 'https://roundfit.co/terms';

export default function ProfileScreen() {
  const P = useSettingsPalette();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const posthog = usePostHog();
  const { signOut, deleteAccount } = useAuth();
  const { preference } = useTheme();
  const { profile, avatarUrl, avatarLetter, updateProfile } = useProfile();

  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [checkinPreviewOpen, setCheckinPreviewOpen] = useState(false);
  const [photoPreviewOpen, setPhotoPreviewOpen] = useState(false);

  const { present, uploading, overlay } = useAvatarPhotoActions({
    avatarUrl,
    avatarLetter,
    name: profile?.name || undefined,
    onUpdated: (url) => updateProfile({ avatarUrl: url }),
  });

  const themeLabel =
    preference === 'system' ? 'System' : preference === 'dark' ? 'Dark' : 'Light';

  const handleSignOut = () => {
    posthog.capture('user_signed_out');
    posthog.reset();
    signOut();
  };

  return (
    <>
    <ScrollView
      style={{ flex: 1, backgroundColor: P.bg }}
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={{ paddingTop: insets.top + 6, paddingBottom: insets.bottom + 96 }}
      showsVerticalScrollIndicator={false}
    >
      <ProfileHeader P={P} title="Profile" />

      <ProfileUserCard
        P={P}
        name={profile?.name || '—'}
        email={profile?.email || '—'}
        avatarUrl={avatarUrl}
        avatarLetter={avatarLetter}
        uploading={uploading}
        onAvatarPress={present}
        onPress={() => router.push('/(tabs)/profile/you')}
      />

      {/* ── Account ───────────────────────────────────────────────────── */}
      <ProfileGroup P={P} title="Account">
        <ProfileRow P={P} icon={CreditCard} label="Subscription" iconBg="#F97316"
          onPress={() => router.push('/(tabs)/profile/subscription')} />
        <ProfileDivider P={P} />
        <ProfileRow P={P} icon={ShieldCheck} label="Password & Security" iconBg="#007AFF"
          onPress={() => router.push('/(tabs)/profile/security')} />
        <ProfileDivider P={P} />
        <ProfileRow P={P} icon={UserCog} label="Account & Data" iconBg="#8E8E93"
          onPress={() => router.push('/(tabs)/profile/account')} />
      </ProfileGroup>

      {/* ── Health & Devices ──────────────────────────────────────────── */}
      <ProfileGroup P={P} title="Health & Devices">
        <ProfileRow P={P} icon={HeartPulse} label="Apple Health & Devices" iconBg="#FF2D55"
          onPress={() => router.push('/(tabs)/profile/health')} />
      </ProfileGroup>

      {/* ── Achievements ──────────────────────────────────────────────── */}
      <TourTarget id="profile_badges">
        <ProfileGroup P={P} title="Achievements">
          <ProfileRow P={P} icon={Award} label="Badges" iconBg="#FF9F0A"
            onPress={() => router.push('/(tabs)/profile/badges')} />
        </ProfileGroup>
      </TourTarget>

      {/* ── Tracking ──────────────────────────────────────────────────── */}
      {CYCLE_ENABLED && profile?.sex === 'female' && (
        <ProfileGroup P={P} title="Tracking">
          <ProfileRow P={P} icon={Flower2} label="Cycle Tracking" iconBg="#FF375F"
            onPress={() => router.push('/(tabs)/profile/cycle')} />
        </ProfileGroup>
      )}

      {/* ── Personalization ───────────────────────────────────────────── */}
      <ProfileGroup P={P} title="Personalization">
        <ProfileRow P={P} icon={Bell} label="Notifications" iconBg="#FF3B30"
          onPress={() => router.push('/(tabs)/profile/notifications')} />
        <ProfileDivider P={P} />
        <ProfileRow P={P} icon={Sun} label="Theme" iconBg="#5856D6" value={themeLabel}
          onPress={() => router.push('/(tabs)/profile/theme')} />
      </ProfileGroup>

      {/* ── Support & Help ────────────────────────────────────────────── */}
      <ProfileGroup P={P} title="Support & Help">
        <ProfileRow P={P} icon={HelpCircle} label="Help Center" iconBg="#0A84FF"
          onPress={() => router.push('/(tabs)/profile/help')} />
        <ProfileDivider P={P} />
        <ProfileRow P={P} icon={BookOpen} label="Health Sources" iconBg="#30B0C7"
          onPress={() => router.push('/(tabs)/profile/sources')} />
        <ProfileDivider P={P} />
        <ProfileRow P={P} icon={Shield} label="Privacy Policy" iconBg="#34C759"
          onPress={() => WebBrowser.openBrowserAsync(PRIVACY_URL)} />
        <ProfileDivider P={P} />
        <ProfileRow P={P} icon={FileText} label="Terms of Service" iconBg="#8E8E93"
          onPress={() => WebBrowser.openBrowserAsync(TERMS_URL)} />
      </ProfileGroup>

      {/* Internal paywall preview — stripped from production builds. */}
      {__DEV__ && (
        <ProfileGroup P={P} title="Dev">
          <ProfileRow
            P={P}
            icon={ClipboardCheck}
            label="Daily Check-in"
            onPress={() => setCheckinPreviewOpen(true)}
          />
          <ProfileDivider P={P} />
          <ProfileRow
            P={P}
            icon={Camera}
            label="AI Food Result"
            onPress={() => setPhotoPreviewOpen(true)}
          />
          <ProfileDivider P={P} />
          <ProfileRow
            P={P}
            icon={Layers}
            label="Sheet gallery"
            iconBg="#5856D6"
            onPress={() => router.push('/(tabs)/profile/dev-sheets')}
          />
        </ProfileGroup>
      )}

      {__DEV__ && (
        <ProfileGroup P={P} title="Paywall">
          <ProfileRow
            P={P}
            icon={PanelsTopLeft}
            label="Official Paywall"
            iconBg="#AF52DE"
            onPress={() => router.push({ pathname: '/paywall', params: { source: 'settings' } })}
          />
          <ProfileDivider P={P} />
          <ProfileRow
            P={P}
            icon={Sparkles}
            label="New Paywall Design"
            iconBg="#AF52DE"
            onPress={() => router.push('/new-paywall')}
          />
        </ProfileGroup>
      )}

      {/* ── Session ───────────────────────────────────────────────────── */}
      <ProfileGroup P={P} title="Session">
        <ProfileRow P={P} icon={LogOut} label="Log Out" color="#EF4444" hideChevron bold filled
          onPress={handleSignOut} />
      </ProfileGroup>

      {/* ── Danger Zone ───────────────────────────────────────────────── */}
      <ProfileGroup P={P} title="Danger Zone">
        <ProfileRow P={P} icon={Trash2} label="Delete Account" color="#EF4444" hideChevron bold filled
          onPress={() => setDeleteModalOpen(true)} />
      </ProfileGroup>

      <Text style={[s.version, { color: P.faint }]}>RoundFit v1.0.0</Text>

      {/* Avatar actions sheet + viewer */}
      {overlay}
    </ScrollView>

    {/* Outside the ScrollView on purpose: a Modal still receives touches through
        its React parent, and a ScrollView's default keyboard handling spends the
        first tap closing the keyboard. Inside it, "Delete account permanently"
        needed two taps while the confirm field had focus. */}
    {__DEV__ && (
      <CheckinModal
        visible={checkinPreviewOpen}
        onClose={() => setCheckinPreviewOpen(false)}
        preview
      />
    )}
    {__DEV__ && (
      <PhotoAnalysisModal
        visible={photoPreviewOpen}
        imageUri={DEV_PREVIEW_IMAGE}
        base64Image=""
        onClose={() => setPhotoPreviewOpen(false)}
        devPreview
      />
    )}
    <DeleteAccountModal
      visible={deleteModalOpen}
      onClose={() => setDeleteModalOpen(false)}
      onDelete={deleteAccount}
    />
    </>
  );
}

const s = StyleSheet.create({
  version: { textAlign: 'center', fontSize: 12, paddingTop: 28 },
});
