'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  FiUser,
  FiPhone,
  FiVolume2,
  FiMic,
  FiSpeaker,
  FiCheckCircle,
  FiAlertCircle,
  FiPlay,
  FiStopCircle,
  FiRefreshCw,
  FiWifi,
  FiWifiOff,
  FiMusic,
  FiBell,
  FiEye,
  FiMousePointer,
  FiMoon,
  FiZap,
  FiX,
  FiPlus,
  FiTrash2,
  FiShield,
  FiChevronDown,
  FiCheck,
} from 'react-icons/fi';
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Button,
  Input,
  StyledSelect,
} from '@/components/ui';
import { useAuthStore } from '@/lib/stores';
import { usePermissions } from '@/lib/hooks/usePermissions';
import { useSipStore } from '@/lib/stores/sip';
import { useNotificationSettings } from '@/lib/stores/notificationSettings';
import { callAudioService, AVAILABLE_RINGTONES, type AudioSettings } from '@/lib/sip';
import {
  useDndStatus,
  useToggleDnd,
  useSpeedDial,
  useSetSpeedDial,
  useRemoveSpeedDial,
  useContacts,
  useBlockedContacts,
  useBlockContact,
  useUnblockContact,
  useWaStatus,
} from '@/lib/hooks';
import { FaWhatsapp } from 'react-icons/fa';
import type { SpeedDialEntry } from '@/lib/api';
import { formatPhoneUS, normalizePhone } from '@/lib/utils/phone';
import { formatRelativeTime } from '@/lib/utils/datetime';
import { PageTransition } from '@/components/phone';
import { toast } from '@/lib/stores/toast';

// Reusable Toggle Switch Component
function ToggleSwitch({
  enabled,
  onChange,
  disabled = false,
}: {
  enabled: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      onClick={onChange}
      disabled={disabled}
      className={`relative flex-shrink-0 w-11 h-6 rounded-full transition-colors ${
        enabled ? 'bg-[var(--primary-600)]' : 'bg-gray-300 dark:bg-gray-600'
      } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
    >
      <span
        className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${
          enabled ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

// Info Row Component
function InfoRow({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-[var(--border)] last:border-0">
      <span className="text-sm text-[var(--muted-foreground)]">{label}</span>
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium text-[var(--foreground)]">{value}</span>
        {icon}
      </div>
    </div>
  );
}

// Setting Row Component — icon + label/description + right control
function SettingRow({
  icon,
  iconBg,
  label,
  description,
  children,
}: {
  icon: React.ReactNode;
  iconBg: string;
  label: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`w-9 h-9 rounded-lg flex-shrink-0 flex items-center justify-center ${iconBg}`}
        >
          {icon}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium text-[var(--foreground)]">{label}</p>
          <p className="text-xs text-[var(--muted-foreground)] truncate">{description}</p>
        </div>
      </div>
      <div className="flex-shrink-0">{children}</div>
    </div>
  );
}

/**
 * Styled device dropdown — replaces the native <select> so the open list
 * matches the app (rounded card menu) instead of the OS's boxy picker, and is
 * anchored to the trigger (left-0 right-0) so it can't spill out of the UI.
 */
function DeviceSelect({
  icon,
  label,
  value,
  options,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDocMouseDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [open]);

  return (
    <div>
      <label className="flex items-center gap-2 text-sm font-medium text-[var(--foreground)] mb-2">
        {icon}
        {label}
      </label>
      <div className="relative" ref={ref}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-haspopup="listbox"
          aria-expanded={open}
          className="w-full h-10 flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--input)] px-3 text-sm text-[var(--foreground)] hover:border-[var(--primary-400)] focus:outline-none focus:ring-2 focus:ring-[var(--primary-600)] transition-colors"
        >
          <span className="truncate text-left">{selected?.label ?? 'System Default'}</span>
          <FiChevronDown
            className={`w-4 h-4 flex-shrink-0 text-[var(--muted-foreground)] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
        {open && (
          <div
            role="listbox"
            className="absolute left-0 right-0 top-full mt-1 z-50 max-h-64 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--card)] shadow-lg py-1"
          >
            {options.map((o) => {
              const isSel = o.value === value;
              return (
                <button
                  key={o.value}
                  type="button"
                  role="option"
                  aria-selected={isSel}
                  onClick={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-sm text-left transition-colors ${
                    isSel
                      ? 'bg-[var(--primary-50)] dark:bg-[var(--primary-900)]/20 text-[var(--primary-700)] dark:text-[var(--primary-300)]'
                      : 'text-[var(--foreground)] hover:bg-[var(--muted)]'
                  }`}
                >
                  <FiCheck
                    className={`w-4 h-4 flex-shrink-0 text-[var(--primary-600)] ${isSel ? 'opacity-100' : 'opacity-0'}`}
                  />
                  <span className="truncate">{o.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const { user } = useAuthStore();
  const { data: waStatus } = useWaStatus();
  // A feature is only truly available when the user's flag is on AND the
  // tenant is subscribed to the module — mirror the nav/"Not subscribed" gating.
  const { isModuleEnabled } = usePermissions();
  const {
    audioDevices,
    selectedAudioInput,
    selectedAudioOutput,
    refreshAudioDevices,
    setAudioInput,
    setAudioOutput,
    currentServer,
    connectionState,
    isRegistered,
  } = useSipStore();

  // Notification settings for auto-mark as read
  const { autoMarkOnView, autoMarkOnScroll, setSetting } = useNotificationSettings();

  const [audioSettings, setAudioSettings] = useState<AudioSettings>(() =>
    callAudioService.getSettings()
  );
  const [isPlayingRingback, setIsPlayingRingback] = useState(false);
  const [previewingRingtoneId, setPreviewingRingtoneId] = useState<string | null>(null);

  useEffect(() => {
    refreshAudioDevices();
    callAudioService.initialize().then(() => {
      setAudioSettings(callAudioService.getSettings());
    });
  }, [refreshAudioDevices]);

  const handleAudioSettingsChange = useCallback((updates: Partial<AudioSettings>) => {
    callAudioService.updateSettings(updates);
    setAudioSettings(callAudioService.getSettings());
  }, []);

  const handlePreviewRingtone = useCallback(
    (ringtoneId: string) => {
      if (previewingRingtoneId === ringtoneId) {
        callAudioService.stopPreview();
        setPreviewingRingtoneId(null);
      } else {
        callAudioService.stopAll();
        setIsPlayingRingback(false);
        callAudioService.previewRingtone(ringtoneId);
        setPreviewingRingtoneId(ringtoneId);
        setTimeout(() => {
          callAudioService.stopPreview();
          setPreviewingRingtoneId(null);
        }, 5000);
      }
    },
    [previewingRingtoneId]
  );

  const handleSelectRingtone = useCallback(
    (ringtoneId: string) => {
      handleAudioSettingsChange({ selectedRingtone: ringtoneId });
    },
    [handleAudioSettingsChange]
  );

  const handleTestRingback = useCallback(() => {
    if (isPlayingRingback) {
      callAudioService.stopRingback();
      setIsPlayingRingback(false);
    } else {
      callAudioService.stopAll();
      setPreviewingRingtoneId(null);
      callAudioService.playRingback();
      setIsPlayingRingback(true);
      setTimeout(() => {
        callAudioService.stopRingback();
        setIsPlayingRingback(false);
      }, 6000);
    }
  }, [isPlayingRingback]);

  useEffect(() => {
    return () => {
      callAudioService.stopAll();
    };
  }, []);

  const inputDevices = audioDevices.filter((d) => d.kind === 'audioinput');
  const outputDevices = audioDevices.filter((d) => d.kind === 'audiooutput');

  // DND hooks
  const { data: dndStatus, isLoading: dndLoading } = useDndStatus();
  const toggleDnd = useToggleDnd();

  // Speed Dial hooks
  const { data: speedDialEntries, isLoading: speedDialLoading } = useSpeedDial();
  const setSpeedDial = useSetSpeedDial();
  const removeSpeedDial = useRemoveSpeedDial();
  const { data: contacts } = useContacts();

  // Speed dial editing state
  const [editingSpeedDial, setEditingSpeedDial] = useState<number | null>(null);
  const [speedDialNumber, setSpeedDialNumber] = useState('');
  const [speedDialName, setSpeedDialName] = useState('');

  // Blocked contacts hooks
  const { data: blockedContacts, isLoading: blockedLoading } = useBlockedContacts();
  const blockContact = useBlockContact();
  const unblockContact = useUnblockContact();
  const [blockNumberInput, setBlockNumberInput] = useState('');

  const handleBlockNumber = useCallback(() => {
    const normalized = normalizePhone(blockNumberInput);
    if (!normalized) return;
    blockContact.mutate(normalized, {
      onSuccess: () => {
        toast.success('Number blocked');
        setBlockNumberInput('');
      },
      onError: () => toast.error('Failed to block number'),
    });
  }, [blockContact, blockNumberInput]);

  const handleToggleDnd = useCallback(async () => {
    if (dndStatus) {
      await toggleDnd.mutateAsync(!dndStatus.enabled);
    }
  }, [dndStatus, toggleDnd]);

  const handleSetSpeedDial = useCallback(
    async (position: number) => {
      if (!speedDialNumber.trim()) return;
      await setSpeedDial.mutateAsync({
        position,
        phoneNumber: speedDialNumber.trim(),
        name: speedDialName.trim() || undefined,
      });
      setEditingSpeedDial(null);
      setSpeedDialNumber('');
      setSpeedDialName('');
    },
    [setSpeedDial, speedDialNumber, speedDialName]
  );

  const handleRemoveSpeedDial = useCallback(
    async (position: number) => {
      await removeSpeedDial.mutateAsync(position);
    },
    [removeSpeedDial]
  );

  const handleEditSpeedDial = useCallback((position: number, entry?: SpeedDialEntry) => {
    setEditingSpeedDial(position);
    setSpeedDialNumber(entry?.phoneNumber || '');
    setSpeedDialName(entry?.name || '');
  }, []);

  const handleCancelSpeedDialEdit = useCallback(() => {
    setEditingSpeedDial(null);
    setSpeedDialNumber('');
    setSpeedDialName('');
  }, []);

  // Get speed dial entry for a position
  const getSpeedDialEntry = useCallback(
    (position: number) => speedDialEntries?.find((e) => e.position === position),
    [speedDialEntries]
  );

  const selectedRingtoneName =
    AVAILABLE_RINGTONES.find((r) => r.id === audioSettings.selectedRingtone)?.name ||
    'Classic Phone';

  return (
    <PageTransition>
      <div className="space-y-6 max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[var(--foreground)]">Settings</h1>
            <p className="text-[var(--muted-foreground)] text-sm mt-1">
              Manage your phone preferences and account details
            </p>
          </div>
          <div
            className={`flex items-center gap-2 px-3 py-2 rounded-full text-sm font-medium ${
              isRegistered
                ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
                : connectionState === 'connecting'
                  ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400'
                  : 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400'
            }`}
          >
            {isRegistered ? <FiWifi className="w-4 h-4" /> : <FiWifiOff className="w-4 h-4" />}
            <span>
              {isRegistered
                ? 'Connected'
                : connectionState === 'connecting'
                  ? 'Connecting...'
                  : 'Disconnected'}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* ─── Left Column ─── */}
          <div className="space-y-6">
            {/* Profile */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FiUser className="w-4 h-4 text-[var(--primary-600)]" />
                  Profile
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <InfoRow label="Name" value={user?.fullName || 'Not set'} />
                <InfoRow label="Email" value={user?.email || 'Not set'} />
                <InfoRow
                  label="Role"
                  value={
                    user?.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : 'User'
                  }
                />
                <InfoRow
                  label="Caller ID"
                  value={user?.senderPhone ? formatPhoneUS(user.senderPhone) : 'Not configured'}
                />
                {user?.phoneNumbers &&
                  user.phoneNumbers.filter(
                    (pn) =>
                      pn.phoneNumber.replace(/\D/g, '') !== user.senderPhone?.replace(/\D/g, '')
                  ).length > 0 && (
                    <div className="flex items-center justify-between py-3 border-b border-[var(--border)]">
                      <span className="text-sm text-[var(--muted-foreground)]">Other Numbers</span>
                      <div className="flex flex-col items-end gap-0.5">
                        {user.phoneNumbers
                          .filter(
                            (pn) =>
                              pn.phoneNumber.replace(/\D/g, '') !==
                              user.senderPhone?.replace(/\D/g, '')
                          )
                          .map((pn) => (
                            <span
                              key={pn.id || pn.phoneNumber}
                              className="text-sm font-medium text-[var(--foreground)]"
                            >
                              {formatPhoneUS(pn.phoneNumber)}
                            </span>
                          ))}
                      </div>
                    </div>
                  )}
                <InfoRow
                  label="Phone"
                  value={user?.sipUsername ? 'Active' : 'Not configured'}
                  icon={
                    <FiCheckCircle
                      className={`w-4 h-4 ${user?.sipUsername ? 'text-green-500' : 'text-gray-400'}`}
                    />
                  }
                />
                {waStatus?.assignedNumber && (
                  <InfoRow
                    label="WhatsApp Number"
                    value={formatPhoneUS(waStatus.assignedNumber.displayPhone)}
                    icon={<FaWhatsapp className="w-4 h-4 text-green-500" />}
                  />
                )}
              </CardContent>
            </Card>

            {/* Connection */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FiPhone className="w-4 h-4 text-[var(--primary-600)]" />
                  Connection
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <InfoRow
                  label="Status"
                  value={
                    isRegistered
                      ? 'Registered'
                      : connectionState.charAt(0).toUpperCase() + connectionState.slice(1)
                  }
                  icon={
                    isRegistered ? (
                      <FiCheckCircle className="w-4 h-4 text-green-500" />
                    ) : (
                      <FiAlertCircle className="w-4 h-4 text-yellow-500" />
                    )
                  }
                />
                {currentServer && (
                  <InfoRow
                    label="Health"
                    value={currentServer.isHealthy ? 'Healthy' : 'Unhealthy'}
                    icon={
                      currentServer.isHealthy ? (
                        <FiCheckCircle className="w-4 h-4 text-green-500" />
                      ) : (
                        <FiAlertCircle className="w-4 h-4 text-red-500" />
                      )
                    }
                  />
                )}
              </CardContent>
            </Card>

            {/* Features */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FiCheckCircle className="w-4 h-4 text-[var(--primary-600)]" />
                  Features
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 space-y-3">
                <FeatureBadge
                  label="SMS Messaging"
                  enabled={(user?.smsEnabled ?? false) && isModuleEnabled('sms')}
                />
                <FeatureBadge
                  label="Standard SMS"
                  enabled={
                    (user?.smsType === 'standard' || user?.smsType === 'both') &&
                    isModuleEnabled('sms')
                  }
                />
                <FeatureBadge
                  label="Auto SMS Campaign"
                  enabled={
                    (user?.smsType === 'auto' || user?.smsType === 'both') && isModuleEnabled('sms')
                  }
                />
                <FeatureBadge
                  label="WhatsApp"
                  enabled={(waStatus?.waEnabled ?? false) && isModuleEnabled('whatsapp')}
                />
                <FeatureBadge
                  label="Auto-Dialer"
                  enabled={(user?.autoDialerEnabled ?? false) && isModuleEnabled('autodialer')}
                />
              </CardContent>
            </Card>

            {/* Blocked Numbers */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FiShield className="w-4 h-4 text-[var(--primary-600)]" />
                  Blocked Numbers
                  {blockedContacts && blockedContacts.length > 0 && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 font-medium">
                      {blockedContacts.length}
                    </span>
                  )}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 space-y-4">
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="Phone number to block"
                    value={blockNumberInput}
                    onChange={(e) => setBlockNumberInput(e.target.value)}
                    className="flex-1 h-9 text-sm"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleBlockNumber();
                    }}
                  />
                  <Button
                    size="sm"
                    onClick={handleBlockNumber}
                    disabled={blockContact.isPending || !blockNumberInput.trim()}
                  >
                    Block
                  </Button>
                </div>

                {blockedLoading ? (
                  <div className="flex items-center justify-center py-4">
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-[var(--primary-600)] border-t-transparent" />
                  </div>
                ) : blockedContacts && blockedContacts.length > 0 ? (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {blockedContacts.map((blocked) => (
                      <div
                        key={blocked.id}
                        className="flex items-center justify-between py-2 px-3 rounded-lg bg-[var(--muted)]"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--foreground)] truncate">
                            {formatPhoneUS(blocked.phoneNumber)}
                          </p>
                          <div className="flex items-center gap-2 text-xs text-[var(--muted-foreground)]">
                            {blocked.name && <span>{blocked.name}</span>}
                            <span>{formatRelativeTime(blocked.blockedAt)}</span>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            unblockContact.mutate(blocked.id, {
                              onSuccess: () => toast.success('Number unblocked'),
                              onError: () => toast.error('Failed to unblock number'),
                            })
                          }
                          disabled={unblockContact.isPending}
                          className="text-red-600 hover:text-red-700 dark:text-red-400"
                        >
                          Unblock
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm text-[var(--muted-foreground)] text-center py-4">
                    No blocked numbers
                  </p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* ─── Right Column ─── */}
          <div className="space-y-6">
            {/* Call Preferences — DND + History behaviour */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FiBell className="w-4 h-4 text-[var(--primary-600)]" />
                  Call Preferences
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 space-y-5">
                {/* DND */}
                {dndLoading ? (
                  <div className="flex items-center justify-center py-3">
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-[var(--primary-600)] border-t-transparent" />
                  </div>
                ) : (
                  <SettingRow
                    icon={
                      <FiMoon
                        className={`w-4 h-4 ${dndStatus?.enabled ? 'text-red-500' : 'text-gray-500 dark:text-gray-400'}`}
                      />
                    }
                    iconBg={
                      dndStatus?.enabled
                        ? 'bg-red-100 dark:bg-red-900/30'
                        : 'bg-gray-100 dark:bg-gray-800'
                    }
                    label="Do Not Disturb"
                    description={
                      dndStatus?.enabled
                        ? 'All incoming calls are blocked'
                        : 'Calls will ring normally'
                    }
                  >
                    <ToggleSwitch
                      enabled={dndStatus?.enabled ?? false}
                      onChange={handleToggleDnd}
                      disabled={toggleDnd.isPending}
                    />
                  </SettingRow>
                )}

                <div className="border-t border-[var(--border)]" />

                {/* Auto-mark on view */}
                <SettingRow
                  icon={<FiEye className="w-4 h-4 text-blue-600 dark:text-blue-400" />}
                  iconBg="bg-blue-100 dark:bg-blue-900/30"
                  label="Mark Read on View"
                  description="Mark all as read when opening History"
                >
                  <ToggleSwitch
                    enabled={autoMarkOnView}
                    onChange={() => setSetting('autoMarkOnView', !autoMarkOnView)}
                  />
                </SettingRow>

                {/* Auto-mark on scroll */}
                <SettingRow
                  icon={<FiMousePointer className="w-4 h-4 text-purple-600 dark:text-purple-400" />}
                  iconBg="bg-purple-100 dark:bg-purple-900/30"
                  label="Mark Read on Scroll"
                  description="Mark as read when scrolling into view"
                >
                  <ToggleSwitch
                    enabled={autoMarkOnScroll}
                    onChange={() => setSetting('autoMarkOnScroll', !autoMarkOnScroll)}
                  />
                </SettingRow>
              </CardContent>
            </Card>

            {/* Audio Devices */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FiVolume2 className="w-4 h-4 text-[var(--primary-600)]" />
                    Audio Devices
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => refreshAudioDevices()}
                    className="h-8 px-2"
                  >
                    <FiRefreshCw className="w-4 h-4" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="pt-0 space-y-4">
                <DeviceSelect
                  icon={<FiMic className="w-4 h-4 text-[var(--muted-foreground)]" />}
                  label="Microphone"
                  value={selectedAudioInput || ''}
                  options={[
                    { value: '', label: 'System Default' },
                    ...inputDevices.map((device) => ({
                      value: device.deviceId,
                      label: device.label || `Microphone ${device.deviceId.slice(0, 8)}`,
                    })),
                  ]}
                  onChange={setAudioInput}
                />
                <DeviceSelect
                  icon={<FiSpeaker className="w-4 h-4 text-[var(--muted-foreground)]" />}
                  label="Speaker"
                  value={selectedAudioOutput || ''}
                  options={[
                    { value: '', label: 'System Default' },
                    ...outputDevices.map((device) => ({
                      value: device.deviceId,
                      label: device.label || `Speaker ${device.deviceId.slice(0, 8)}`,
                    })),
                  ]}
                  onChange={setAudioOutput}
                />
              </CardContent>
            </Card>

            {/* Ringtone & Sounds */}
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FiMusic className="w-4 h-4 text-[var(--primary-600)]" />
                    Sounds
                  </CardTitle>
                  <ToggleSwitch
                    enabled={audioSettings.enabled}
                    onChange={() => handleAudioSettingsChange({ enabled: !audioSettings.enabled })}
                  />
                </div>
                {!audioSettings.enabled && (
                  <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-2">
                    All sounds are muted
                  </p>
                )}
              </CardHeader>
              <CardContent
                className={`pt-0 space-y-5 ${!audioSettings.enabled ? 'opacity-50 pointer-events-none' : ''}`}
              >
                {/* Volume */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-[var(--foreground)]">Volume</label>
                    <span className="text-sm tabular-nums text-[var(--muted-foreground)]">
                      {Math.round(audioSettings.volume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(audioSettings.volume * 100)}
                    onChange={(e) =>
                      handleAudioSettingsChange({ volume: parseInt(e.target.value) / 100 })
                    }
                    className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-lg appearance-none cursor-pointer accent-[var(--primary-600)]"
                  />
                </div>

                <div className="border-t border-[var(--border)]" />

                {/* Incoming Ringtone */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-[var(--foreground)]">
                      Incoming Ringtone
                    </p>
                    <ToggleSwitch
                      enabled={audioSettings.ringtoneEnabled}
                      onChange={() =>
                        handleAudioSettingsChange({
                          ringtoneEnabled: !audioSettings.ringtoneEnabled,
                        })
                      }
                    />
                  </div>

                  {audioSettings.ringtoneEnabled && (
                    <div className="flex items-center gap-2">
                      <StyledSelect
                        value={audioSettings.selectedRingtone}
                        onChange={(v) => handleSelectRingtone(v)}
                        className="flex-1"
                      >
                        {AVAILABLE_RINGTONES.map((ringtone) => (
                          <option key={ringtone.id} value={ringtone.id}>
                            {ringtone.name}
                          </option>
                        ))}
                      </StyledSelect>
                      <button
                        onClick={() => handlePreviewRingtone(audioSettings.selectedRingtone)}
                        className={`flex-shrink-0 w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${
                          previewingRingtoneId === audioSettings.selectedRingtone
                            ? 'bg-red-500 text-white'
                            : 'bg-[var(--muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                        }`}
                        aria-label={
                          previewingRingtoneId === audioSettings.selectedRingtone
                            ? 'Stop preview'
                            : 'Preview ringtone'
                        }
                      >
                        {previewingRingtoneId === audioSettings.selectedRingtone ? (
                          <FiStopCircle className="w-4 h-4" />
                        ) : (
                          <FiPlay className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                <div className="border-t border-[var(--border)]" />

                {/* Outgoing Ringback */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={handleTestRingback}
                      className={`flex-shrink-0 w-9 h-9 rounded-lg flex items-center justify-center transition-colors ${
                        isPlayingRingback
                          ? 'bg-red-500 text-white'
                          : 'bg-[var(--muted)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                      }`}
                      aria-label={isPlayingRingback ? 'Stop ringback' : 'Preview ringback'}
                    >
                      {isPlayingRingback ? (
                        <FiStopCircle className="w-4 h-4" />
                      ) : (
                        <FiPlay className="w-4 h-4" />
                      )}
                    </button>
                    <div>
                      <p className="text-sm font-medium text-[var(--foreground)]">
                        Outgoing Ringback
                      </p>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Sound while waiting for answer
                      </p>
                    </div>
                  </div>
                  <ToggleSwitch
                    enabled={audioSettings.ringbackEnabled}
                    onChange={() =>
                      handleAudioSettingsChange({ ringbackEnabled: !audioSettings.ringbackEnabled })
                    }
                  />
                </div>
              </CardContent>
            </Card>

            {/* Speed Dial */}
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FiZap className="w-4 h-4 text-[var(--primary-600)]" />
                  Speed Dial
                </CardTitle>
                <p className="text-xs text-[var(--muted-foreground)] mt-1">
                  Long-press 1–9 on the dialpad
                </p>
              </CardHeader>
              <CardContent className="pt-0">
                {speedDialLoading ? (
                  <div className="flex items-center justify-center py-4">
                    <div className="animate-spin rounded-full h-5 w-5 border-2 border-[var(--primary-600)] border-t-transparent" />
                  </div>
                ) : (
                  <div className="space-y-2">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((position) => {
                      const entry = getSpeedDialEntry(position);
                      const isEditing = editingSpeedDial === position;

                      return (
                        <div key={position} className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-[var(--muted)] flex-shrink-0 flex items-center justify-center text-sm font-semibold text-[var(--foreground)]">
                            {position}
                          </div>
                          {isEditing ? (
                            <div className="flex-1 flex items-center gap-2">
                              <Input
                                placeholder="Phone number"
                                value={speedDialNumber}
                                onChange={(e) => setSpeedDialNumber(e.target.value)}
                                className="flex-1 h-8 text-sm"
                              />
                              <Input
                                placeholder="Name (optional)"
                                value={speedDialName}
                                onChange={(e) => setSpeedDialName(e.target.value)}
                                className="flex-1 h-8 text-sm"
                              />
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => handleSetSpeedDial(position)}
                                disabled={setSpeedDial.isPending || !speedDialNumber.trim()}
                              >
                                <FiCheckCircle className="w-4 h-4 text-green-500" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                onClick={handleCancelSpeedDialEdit}
                              >
                                <FiX className="w-4 h-4" />
                              </Button>
                            </div>
                          ) : entry ? (
                            <div className="flex-1 flex items-center justify-between min-w-0">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-[var(--foreground)] truncate">
                                  {entry.name || entry.phoneNumber}
                                </p>
                                {entry.name && (
                                  <p className="text-xs text-[var(--muted-foreground)] truncate">
                                    {entry.phoneNumber}
                                  </p>
                                )}
                              </div>
                              <div className="flex items-center gap-1 flex-shrink-0">
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() => handleEditSpeedDial(position, entry)}
                                >
                                  <FiPhone className="w-3 h-3" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-sm"
                                  onClick={() => handleRemoveSpeedDial(position)}
                                  disabled={removeSpeedDial.isPending}
                                >
                                  <FiTrash2 className="w-3 h-3 text-red-500" />
                                </Button>
                              </div>
                            </div>
                          ) : (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="flex-1 justify-start text-[var(--muted-foreground)]"
                              onClick={() => handleEditSpeedDial(position)}
                            >
                              <FiPlus className="w-3 h-3 mr-1" />
                              Add speed dial
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}

// Feature Badge Component
function FeatureBadge({ label, enabled }: { label: string; enabled: boolean }) {
  return (
    <div className="flex items-center justify-between py-2">
      <span className="text-sm text-[var(--foreground)]">{label}</span>
      <span
        className={`text-xs px-2 py-1 rounded-full font-medium ${
          enabled
            ? 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400'
            : 'bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400'
        }`}
      >
        {enabled ? 'Enabled' : 'Disabled'}
      </span>
    </div>
  );
}
