import { FC, useCallback, useEffect, useState } from "react";
import MainLayout from "./layout/MainLayout";
import { ServerSidebar } from "./sidebar/ServerSidebar";
import { ChannelList } from "./channel/ChannelList";
import UserFooter from "./sidebar/UserFooter";
import { ChatPanel } from "./chat/ChatPanel";
import { LoginView } from "./auth/LoginView";
import { SettingsModal } from "./ui/SettingsModal";
import { VoiceGrid } from "./channel/VoiceGrid";
import { useDashboardState } from "../hooks/useDashboardState";
import { useVoiceActivity } from "../hooks/useVoiceActivity";
import { useVoiceGrid } from "../hooks/useVoiceGrid";
import { useStreamStore } from "../context/StreamContext";
import { displayNameWithTag } from "../lib/identity-tag";
import FriendsBar from "./friends/FriendsBar";
import { useFriendsBar } from "../hooks/useFriendsBar";
import { useChatStore } from "../context/ChatContext";
import DmPanel from "./dm/DmPanel";

/**
 * Main authenticated view. Composes MainLayout with all panels.
 * Business logic comes from useDashboardState hook.
 * All hooks must be called before any conditional return.
 */
const AuthenticatedView: FC = () => {
    const {
        isAuthenticated, username, userId, login, logout, recover,
        activeServer, activeChannelId, setActiveChannelId,
        activeTextChannelId, setActiveTextChannelId,
        setActiveView,
        voice, createChannel, deleteChannel, deleteServer,
        isSettingsOpen, setIsSettingsOpen,
        updater, isOwner,
    } = useDashboardState();

    const speakingUsers = useVoiceActivity(
        voice.remoteStreams,
        voice.localUserId,
        voice.rawLocalStream,
        voice.isMuted,
    );

    /** Pending voice channel ID bridges the gap between click and mic init */
    const [pendingVoiceId, setPendingVoiceId] = useState<string | null>(null);
    useEffect(() => {
        if (voice.channelId) setPendingVoiceId(null);
    }, [voice.channelId]);

    const _voiceChannelId = voice.channelId ?? pendingVoiceId;
    const _isInVoice = _voiceChannelId !== null;

    const { stream: screenStream, isStreaming, startCapture, stopCapture } = useStreamStore();

    const { tiles, spotlightUserId, handleSpotlight } = useVoiceGrid({
        participants: voice.participants,
        localUserId: voice.localUserId,
        localUsername: username ?? '',
        localStream: voice.localStream,
        localScreenStream: screenStream,
        remoteStreams: voice.remoteStreams,
        remoteVideoStreams: voice.remoteVideoStreams,
        speakingUsers,
        voiceAvatar: voice.voiceAvatar,
        channelId: _voiceChannelId,
        isMuted: voice.isMuted,
        isDeafened: voice.isDeafened,
    });

    /** Keep the SFU publication in sync with the capture, however it ends (button or browser "stop sharing"). */
    useEffect(() => {
        if (screenStream) voice.addScreenTrack(screenStream);
        else voice.removeScreenTrack();
    }, [screenStream]);

    const handleToggleStream = useCallback(async () => {
        if (isStreaming) stopCapture();
        else await startCapture();
    }, [isStreaming, startCapture, stopCapture]);

    const friendsBar = useFriendsBar();
    const { setActiveChannelId: setChatChannelId } = useChatStore();

    // Sync active text channel into ChatContext
    useEffect(() => {
        setChatChannelId(activeTextChannelId);
    }, [activeTextChannelId, setChatChannelId]);

    const handleLeaveVoice = useCallback(() => {
        voice.leaveChannel();
        setPendingVoiceId(null);
        setActiveView('chat');
    }, [voice, setActiveView]);

    if (!isAuthenticated) return <LoginView onLogin={login} onRecover={recover} />;

    const handleSelectChannel = (channelId: string) => {
        const _channel = activeServer?.channels.find(c => c.id === channelId);
        if (_channel?.type === 'text') {
            const _next = activeTextChannelId === channelId ? null : channelId;
            setActiveTextChannelId(_next);
            setActiveChannelId(_next);
        } else {
            setActiveView('voice');
            setActiveChannelId(channelId);
        }
    };

    const handleJoinVoice = (channelId: string) => {
        if (username) {
            setPendingVoiceId(channelId);
            voice.joinChannel(channelId, username);
        }
    };


    const sidebar = (
        <div className="flex flex-col h-full w-full overflow-hidden">
            {activeServer ? (
                <ChannelList
                    server={activeServer}
                    activeChannelId={activeTextChannelId ?? activeChannelId}
                    voiceChannelId={voice.channelId}
                    onSelectChannel={handleSelectChannel}
                    onJoinVoice={handleJoinVoice}
                    onCreateChannel={(ch) => createChannel(activeServer.id, ch)}
                    onDeleteChannel={(chId) => deleteChannel(activeServer.id, chId)}
                    onDeleteServer={() => deleteServer(activeServer.id)}
                    isOwner={isOwner}
                    participants={voice.participants}
                    speakingUsers={speakingUsers}
                />
            ) : (
                <div className="flex-1 flex flex-col items-center justify-center gap-4 px-6 text-center">
                    <div className="w-14 h-14 rounded-2xl glass-heavy flex items-center justify-center border border-cyan-500/20 shadow-[0_0_20px_rgba(34,211,238,0.1)]">
                        <span className="text-2xl font-black text-cyan-400/60">V</span>
                    </div>
                    <p className="text-cyan-100/40 text-sm font-medium leading-relaxed">
                        Créez ou sélectionnez un serveur pour commencer.
                    </p>
                </div>
            )}
        </div>
    );

    const sidebarFooter = (
        <UserFooter
            onLogout={logout}
            onLeave={handleLeaveVoice}
            username={username && userId ? displayNameWithTag(username, userId) : "Utilisateur"}
            isConnected={voice.isConnected}
            isMuted={voice.isMuted}
            onToggleMute={voice.toggleMute}
            isDeafened={voice.isDeafened}
            onToggleDeafen={voice.toggleDeafen}
            channelId={_voiceChannelId}
            isSpeaking={speakingUsers.get(voice.localUserId) ?? false}
            onStream={handleToggleStream}
            isStreaming={isStreaming}
            networkQuality={voice.networkQuality}
            ping={voice.ping}
            averagePing={voice.averagePing}
            packetLoss={voice.packetLoss}
            onOpenSettings={() => setIsSettingsOpen(true)}
            avatarUrl={voice.voiceAvatar}
        />
    );

    const _voiceChannelName = activeServer?.channels.find(c => c.id === _voiceChannelId)?.name ?? 'vocal';
    const _textChannelName = activeServer?.channels.find(c => c.id === activeTextChannelId)?.name ?? 'chat';

    return (
        <main id="bento-area" className="flex-1 relative overflow-hidden h-full z-10">
            <ServerSidebar />

            <FriendsBar
                friends={friendsBar.friends}
                pending={friendsBar.pending}
                onSendRequest={friendsBar.sendRequest}
                onAccept={friendsBar.acceptRequest}
                onReject={friendsBar.rejectRequest}
                onRemove={friendsBar.removeFriend}
            />

            <MainLayout
                sidebar={sidebar}
                sidebarFooter={sidebarFooter}
                channelName={_voiceChannelName}
                isInVoice={_isInVoice}
            >
                <VoiceGrid
                    tiles={tiles}
                    spotlightUserId={spotlightUserId}
                    onSpotlight={handleSpotlight}
                    localUserId={voice.localUserId}
                />
            </MainLayout>

            {activeTextChannelId && (
                <ChatPanel
                    channelName={_textChannelName}
                    onClose={() => setActiveTextChannelId(null)}
                />
            )}

            {/* Floating direct-message panel — renders only when a DM is open. */}
            <DmPanel />

            <SettingsModal
                isOpen={isSettingsOpen}
                onClose={() => setIsSettingsOpen(false)}
                updateAvailable={updater.updateAvailable}
                updateStatus={updater.updateStatus}
                triggerUpdate={updater.triggerUpdate}
                checkForUpdate={updater.checkForUpdate}
            />
        </main>
    );
};

export default AuthenticatedView;

