/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useState } from 'react';
import {
  Globe,
  Handshake,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Shield,
  Swords,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { MultiplayerVisibility, PublicRoomSummary } from '../types';
import {
  fetchPublicRooms,
  fetchWorldOverview,
  getSavedMayorName,
  getSavedWorldCityName,
  saveMayorName,
  saveWorldCityName,
} from '../services/multiplayer';
import { useLanguage } from '../services/i18n';

type LobbyTab = 'world' | 'coop';

interface MultiplayerLobbyModalProps {
  initialRoomCode?: string | null;
  hasWorldSave?: boolean;
  errorMsg?: string | null;
  isConnecting?: boolean;
  onJoinGlobalWorld: (params: {
    mayorName: string;
    cityName: string;
    resumeExisting: boolean;
  }) => void;
  onCreateCoopRoom: (params: {
    mayorName: string;
    roomName: string;
    visibility: MultiplayerVisibility;
  }) => void;
  onJoinCoopRoom: (params: { mayorName: string; roomCode: string }) => void;
  onClose: () => void;
}

export const MultiplayerLobbyModal: React.FC<MultiplayerLobbyModalProps> = ({
  initialRoomCode = null,
  hasWorldSave = false,
  errorMsg = null,
  isConnecting = false,
  onJoinGlobalWorld,
  onCreateCoopRoom,
  onJoinCoopRoom,
  onClose,
}) => {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<LobbyTab>(initialRoomCode ? 'coop' : 'world');

  const [mayorName, setMayorName] = useState(
    () => getSavedMayorName() || t('Başkan', 'Mayor')
  );
  const [cityName, setCityName] = useState(
    () => getSavedWorldCityName() || 'Autherion'
  );

  // Co-op Room form states
  const [roomName, setRoomName] = useState('');
  const [visibility, setVisibility] = useState<MultiplayerVisibility>('public');
  const [joinCode, setJoinCode] = useState(initialRoomCode || '');

  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [worldStats, setWorldStats] = useState<{ onlineCount: number; totalCities: number }>({
    onlineCount: 0,
    totalCities: 0,
  });
  const [loadingLists, setLoadingLists] = useState(false);

  const refreshData = async () => {
    setLoadingLists(true);
    const [rooms, overview] = await Promise.all([
      fetchPublicRooms(),
      fetchWorldOverview(),
    ]);
    setPublicRooms(rooms);
    setWorldStats(overview);
    setLoadingLists(false);
  };

  useEffect(() => {
    void refreshData();
  }, []);

  const normalizedMayor = mayorName.trim() || t('Başkan', 'Mayor');
  const normalizedCity = cityName.trim() || 'Autherion';

  const handleEnterWorld = (resumeExisting: boolean) => {
    saveMayorName(normalizedMayor);
    saveWorldCityName(normalizedCity);
    onJoinGlobalWorld({
      mayorName: normalizedMayor,
      cityName: normalizedCity,
      resumeExisting,
    });
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    saveMayorName(normalizedMayor);
    onCreateCoopRoom({
      mayorName: normalizedMayor,
      roomName: roomName.trim() || `${normalizedMayor} · Autherion`,
      visibility,
    });
  };

  const handleJoinByCode = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (!cleaned) return;
    saveMayorName(normalizedMayor);
    onJoinCoopRoom({ mayorName: normalizedMayor, roomCode: cleaned });
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md pointer-events-auto">
      <div className="w-full max-w-2xl max-h-[92dvh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col text-white">
        {/* Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-slate-950/80 border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg sm:text-xl font-bold truncate">
                {t('Çevrimiçi Çok Oyunculu', 'Online Multiplayer')}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {t(
                  `Dünyada ${worldStats.onlineCount} aktif başkan · ${worldStats.totalCities} şehir`,
                  `${worldStats.onlineCount} active mayors worldwide · ${worldStats.totalCities} cities`
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('Kapat', 'Close')}
            className="w-10 h-10 rounded-xl border border-slate-700 hover:bg-slate-800 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-2 bg-slate-950/40 border-b border-slate-800 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('world')}
            className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
              activeTab === 'world'
                ? 'bg-cyan-600 border-cyan-400 text-white shadow-md'
                : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Swords className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {t('Küresel Dünya (Rekabet · Ticaret · Savaş)', 'Global World (Compete · Trade · War)')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('coop')}
            className={`flex-1 min-h-[42px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border transition-colors cursor-pointer ${
              activeTab === 'coop'
                ? 'bg-emerald-600 border-emerald-400 text-white shadow-md'
                : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {t('Ortak Şehir Odası (Co-op)', 'Co-op Shared City Room')}
            </span>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-950/60 border border-red-500/60 text-xs sm:text-sm text-red-100">
              {errorMsg}
            </div>
          )}

          {/* Shared Mayor Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-200">
              <span>{t('Başkan Adınız', 'Your Mayor Name')}</span>
              <input
                type="text"
                maxLength={24}
                value={mayorName}
                onChange={(e) => setMayorName(e.target.value)}
                placeholder={t('Örn: Başkan Ahmet', 'e.g. Mayor Alex')}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 focus:outline-none text-sm text-white"
              />
            </label>

            {activeTab === 'world' && (
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-200">
                <span>{t('Şehir Adınız', 'Your City Name')}</span>
                <input
                  type="text"
                  maxLength={28}
                  value={cityName}
                  onChange={(e) => setCityName(e.target.value)}
                  placeholder={t('Örn: Yeni İstanbul', 'e.g. New Aurelia')}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-cyan-400 focus:outline-none text-sm text-white"
                />
              </label>
            )}
          </div>

          {activeTab === 'world' ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                    <Trophy className="w-4 h-4 shrink-0" />
                    <span>{t('Küresel Sıralama', 'World Rankings')}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {t(
                      'Dünyanın dört bir yanındaki şehirlerle nüfus, seviye ve hazine yarışına katılın.',
                      'Compete live in population, city level, and treasury against mayors worldwide.'
                    )}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                    <Handshake className="w-4 h-4 shrink-0" />
                    <span>{t('Ticaret ve Hediyeler', 'Trade & Gifts')}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {t(
                      'Diğer oyuncularla canlı ticaret paktları (+$45/gün) kurun veya konvoy gönderin.',
                      'Sign live trade pacts (+$45/day) with real players or send treasury gifts.'
                    )}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-rose-300">
                    <Shield className="w-4 h-4 shrink-0" />
                    <span>{t('Savaş ve Akınlar', 'Wars & Raids')}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {t(
                      'Rakip şehirlere akın düzenleyip ganimet kazanın; şehrinizi Garnizonlarla koruyun.',
                      'Raid rival cities for war spoils and fortify your island with Garrisons.'
                    )}
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                {hasWorldSave && (
                  <button
                    type="button"
                    disabled={isConnecting}
                    onClick={() => handleEnterWorld(true)}
                    className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60"
                  >
                    {isConnecting ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Globe className="w-5 h-5" />
                    )}
                    <span>{t('Küresel Şehrime Devam Et', 'Continue My Global City')}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isConnecting}
                  onClick={() => handleEnterWorld(false)}
                  className={`w-full py-3.5 px-4 rounded-xl font-bold text-base flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-60 ${
                    hasWorldSave
                      ? 'bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white'
                      : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white'
                  }`}
                >
                  {isConnecting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Swords className="w-5 h-5" />
                  )}
                  <span>
                    {hasWorldSave
                      ? t('Küresel Dünyada Yeni Şehir Kur', 'Start Fresh City in Global World')
                      : t('Küresel Dünyaya Gir', 'Enter Global World')}
                  </span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Join by Invite Code */}
              <form
                onSubmit={handleJoinByCode}
                className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-2.5"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  {t('Davet Kodu ile Ortak Şehre Katıl', 'Join Shared City by Room Code')}
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={8}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="AUT4K2"
                    className="flex-1 px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-cyan-400 focus:outline-none font-mono text-sm uppercase tracking-widest text-white"
                  />
                  <button
                    type="submit"
                    disabled={isConnecting || !joinCode.trim()}
                    className="px-4 py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold text-sm cursor-pointer shrink-0"
                  >
                    {t('Katıl', 'Join')}
                  </button>
                </div>
              </form>

              {/* Create Co-op Room */}
              <form
                onSubmit={handleCreateRoom}
                className="p-3.5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-3"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                  {t('Yeni Ortak Şehir Odası Kur', 'Create New Shared City Room')}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    maxLength={32}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder={t('Oda Adı (İsteğe Bağlı)', 'Room Name (Optional)')}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-emerald-400 focus:outline-none text-sm text-white"
                  />
                  <div className="flex gap-1.5 bg-slate-900 border border-slate-700 rounded-xl p-1">
                    <button
                      type="button"
                      onClick={() => setVisibility('public')}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1 ${
                        visibility === 'public'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>{t('Herkese Açık', 'Public')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibility('private')}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-bold cursor-pointer flex items-center justify-center gap-1 ${
                        visibility === 'private'
                          ? 'bg-amber-600 text-white'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>{t('Özel', 'Private')}</span>
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isConnecting}
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>{t('Ortak Şehir Oluştur', 'Create Shared City')}</span>
                </button>
              </form>

              {/* Active Public Co-op Rooms */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                    {t('Açık Ortak Şehir Odaları', 'Public Shared City Rooms')}
                  </span>
                  <button
                    type="button"
                    onClick={() => void refreshData()}
                    className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingLists ? 'animate-spin' : ''}`} />
                    <span>{t('Yenile', 'Refresh')}</span>
                  </button>
                </div>

                {publicRooms.length === 0 ? (
                  <div className="p-4 rounded-xl bg-slate-950/50 border border-slate-800 text-xs sm:text-sm text-slate-400 text-center">
                    {t(
                      'Şu anda açık ortak oda yok. Yukarıdan hemen yeni bir oda kurabilirsiniz!',
                      'No public co-op rooms active right now. Create one above to invite players!'
                    )}
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                    {publicRooms.map((room) => (
                      <div
                        key={room.roomCode}
                        className="p-3 rounded-xl bg-slate-950/75 border border-slate-800 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-sm text-white truncate">
                            {room.name}{' '}
                            <span className="font-mono text-xs text-cyan-300">
                              #{room.roomCode}
                            </span>
                          </div>
                          <div className="text-xs text-slate-300 mt-0.5 tabular-nums">
                            {room.hostName} · {t('Svy', 'Lvl')} {room.cityLevel} ·{' '}
                            {room.population.toLocaleString()} {t('Vatandaş', 'Citizens')} ·{' '}
                            {room.playerCount}/{room.maxPlayers}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onJoinCoopRoom({
                              mayorName: normalizedMayor,
                              roomCode: room.roomCode,
                            })
                          }
                          className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer shrink-0"
                        >
                          {t('Katıl', 'Join')}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
