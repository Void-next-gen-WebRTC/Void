use serde::{Deserialize, Serialize};

use crate::models::{PendingRequest, UserSummary};

// ---------------------------------------------------------------------------
// Server / Channel data types (used at runtime and in REST API)
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ServerChannel {
    pub id: String,
    pub name: String,
    pub r#type: String,
}

/// Wire-compatible with the browser's `RTCIceServer` dictionary
/// (`urls` / `username` / `credential`), so the client can spread it
/// directly into `new RTCPeerConnection({ iceServers: [...] })`.
#[derive(Debug, Serialize, Deserialize, Clone)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct IceServerConfig {
    pub urls: Vec<String>,
    // Omitted rather than null when `None`, so the schema says `string`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "schema", schemars(with = "String"))]
    pub username: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "schema", schemars(with = "String"))]
    pub credential: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Server {
    pub id: String,
    pub name: String,
    pub owner_public_key: String,
    pub invite_key: String,
    pub icon: Option<String>,
    pub channels: Vec<ServerChannel>,
    #[serde(default)]
    pub members: Vec<String>,
}

// ---------------------------------------------------------------------------
// WebSocket protocol — Client → Server
// ---------------------------------------------------------------------------

/// Message a client sends to the signaling server over the WebSocket,
/// tagged by `type` (the kebab-case variant name).
#[derive(Debug, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(tag = "type", rename_all = "kebab-case")]
pub enum ClientMessage {
    /// Joins a voice channel (or the `global` presence room). The server
    /// answers with [`ServerMessage::Joined`].
    #[serde(rename_all = "camelCase")]
    Join {
        channel_id: String,
        user_id: String,
        username: String,
        /// Device fingerprint recorded by fraud detection.
        fingerprint: Option<String>,
    },
    /// Leaves a voice channel.
    #[serde(rename_all = "camelCase")]
    Leave { channel_id: String, user_id: String },
    /// SDP offer for the client's SFU PeerConnection (initial or renegotiation).
    #[serde(rename_all = "camelCase")]
    Offer {
        /// Raw SDP text.
        #[cfg_attr(feature = "schema", schemars(with = "String"))]
        sdp: serde_json::Value,
    },
    /// SDP answer to a [`ServerMessage::Offer`] renegotiation.
    #[serde(rename_all = "camelCase")]
    Answer {
        /// Raw SDP text.
        #[cfg_attr(feature = "schema", schemars(with = "String"))]
        sdp: serde_json::Value,
    },
    /// ICE candidate trickled by the client's SFU PeerConnection.
    #[serde(rename_all = "camelCase")]
    Ice {
        #[cfg_attr(feature = "schema", schemars(with = "IceCandidateInit"))]
        candidate: serde_json::Value,
    },
    /// Mute / deafen change, relayed to the channel as [`ServerMessage::PeerState`].
    #[serde(rename_all = "camelCase")]
    MediaState {
        channel_id: String,
        user_id: String,
        is_muted: bool,
        is_deafened: bool,
    },
    /// Text message posted in a channel.
    #[serde(rename_all = "camelCase")]
    Chat {
        channel_id: String,
        from: String,
        username: String,
        message: String,
        /// Sender's epoch milliseconds.
        timestamp: u64,
    },

    // -----------------------------------------------------------------------
    // WS-only flows (Phase 3) — replace per-feature REST polling
    // -----------------------------------------------------------------------
    /// Validates the JWT and binds the authenticated user_id to the WS
    /// connection. Required before issuing any RPC call.
    #[serde(rename_all = "camelCase")]
    Authenticate { token: String },

    /// Subscribes the WS to push events for a *text* channel. The server
    /// pushes new chat messages to every subscriber regardless of voice
    /// channel membership.
    #[serde(rename_all = "camelCase")]
    SubscribeChannel { channel_id: String },

    /// Stops the push events of a [`ClientMessage::SubscribeChannel`].
    #[serde(rename_all = "camelCase")]
    UnsubscribeChannel { channel_id: String },

    /// Subscribes to server-level events: member join/leave + presence.
    #[serde(rename_all = "camelCase")]
    SubscribeServer { server_id: String },

    /// Stops the events of a [`ClientMessage::SubscribeServer`].
    #[serde(rename_all = "camelCase")]
    UnsubscribeServer { server_id: String },

    /// Generic request/response envelope. The host routes `method` to the
    /// matching handler and replies with [`ServerMessage::RpcResult`] keyed
    /// by `request_id`.
    #[serde(rename_all = "camelCase")]
    Rpc {
        request_id: String,
        method: String,
        #[serde(default)]
        params: serde_json::Value,
    },

    /// Sends a 1-to-1 direct message to a peer the sender is friends with.
    /// Fan-out is performed server-side via `notify_user`; both the sender
    /// (echo) and the recipient receive a [`ServerMessage::DmMessage`].
    /// `clientMsgId` is echoed back in [`ServerMessage::DmAck`] so the UI
    /// can resolve its optimistic placeholder.
    #[serde(rename_all = "camelCase")]
    DmSend {
        to_user_id: String,
        message: String,
        #[serde(default)]
        client_msg_id: Option<String>,
    },
}

// ---------------------------------------------------------------------------
// WebSocket protocol — Server → Client
// ---------------------------------------------------------------------------

/// Message the signaling server pushes to a client over the WebSocket,
/// tagged by `type` (the kebab-case variant name).
#[derive(Debug, Serialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(tag = "type", rename_all = "kebab-case")]
pub enum ServerMessage {
    /// Confirms a [`ClientMessage::Join`] with the members already in the channel.
    #[serde(rename_all = "camelCase")]
    Joined {
        channel_id: String,
        /// Members present before the joiner (the joiner is not listed).
        peers: Vec<PeerInfo>,
        /// When the channel's call started, epoch milliseconds.
        started_at: u64,
    },
    /// Another member joined the channel.
    #[serde(rename_all = "camelCase")]
    PeerJoined { channel_id: String, peer: PeerInfo },
    /// A member left the channel.
    #[serde(rename_all = "camelCase")]
    PeerLeft { channel_id: String, user_id: String },
    /// SFU answer to the client's [`ClientMessage::Offer`].
    #[serde(rename_all = "camelCase")]
    Answer {
        /// Raw SDP text.
        #[cfg_attr(feature = "schema", schemars(with = "String"))]
        sdp: serde_json::Value,
    },
    /// SFU-initiated renegotiation offer (tracks added or removed).
    #[serde(rename_all = "camelCase")]
    Offer {
        /// Raw SDP text.
        #[cfg_attr(feature = "schema", schemars(with = "String"))]
        sdp: serde_json::Value,
    },
    /// ICE candidate trickled by the SFU-side PeerConnection.
    #[serde(rename_all = "camelCase")]
    Ice {
        #[cfg_attr(feature = "schema", schemars(with = "IceCandidateInit"))]
        candidate: serde_json::Value,
    },
    /// A member's mute / deafen state changed.
    #[serde(rename_all = "camelCase")]
    PeerState {
        channel_id: String,
        user_id: String,
        is_muted: bool,
        is_deafened: bool,
    },
    /// Attributes an incoming media track to the member publishing it, so
    /// the client can match `ontrack` events to users.
    #[serde(rename_all = "camelCase")]
    TrackMap {
        user_id: String,
        /// Track id from the SDP `a=msid` line.
        track_id: String,
        /// Stream id from the SDP `a=msid` line.
        stream_id: String,
        /// `audio` or `video`.
        kind: String,
    },
    /// The member stopped publishing a track announced by
    /// [`ServerMessage::TrackMap`] (e.g. screen share ended).
    #[serde(rename_all = "camelCase")]
    TrackUnmap {
        user_id: String,
        /// Track id from the SDP `a=msid` line.
        track_id: String,
        /// Stream id from the SDP `a=msid` line.
        stream_id: String,
        /// `audio` or `video`.
        kind: String,
    },
    /// Text message posted in a channel.
    #[serde(rename_all = "camelCase")]
    Chat {
        channel_id: String,
        from: String,
        username: String,
        message: String,
        /// Sender's epoch milliseconds.
        timestamp: u64,
    },
    /// Bandwidth the SFU forwards for a member, pushed periodically.
    #[serde(rename_all = "camelCase")]
    Stats {
        user_id: String,
        /// Bits per second.
        bandwidth_bps: u64,
    },
    /// A request failed; `message` is meant for the user.
    Error { message: String },

    // ---- Friend social events ----
    /// Pushed to the recipient when a friend request arrives.
    #[serde(rename_all = "camelCase")]
    FriendRequestReceived { request: PendingRequest },
    /// Pushed to the sender when the recipient accepts the request.
    #[serde(rename_all = "camelCase")]
    FriendRequestAccepted {
        request_id: String,
        friend: UserSummary,
    },
    /// Pushed to the sender when the recipient declines the request.
    #[serde(rename_all = "camelCase")]
    FriendRequestDeclined {
        request_id: String,
        by_user_id: String,
    },
    /// Pushed to the recipient when the sender cancels a pending request.
    #[serde(rename_all = "camelCase")]
    FriendRequestCancelled {
        request_id: String,
        by_user_id: String,
    },
    /// Pushed to the other party when an accepted friendship is removed.
    #[serde(rename_all = "camelCase")]
    FriendRemoved {
        friendship_id: String,
        by_user_id: String,
    },

    // ---- Phase 3 WS-only events ----
    /// Acknowledges an `Authenticate` call. `ok = false` means the WS is
    /// still anonymous and must NOT issue authenticated RPCs.
    #[serde(rename_all = "camelCase")]
    Authenticated { user_id: String, ok: bool },

    /// Pushed once right after a successful `Authenticate`. Carries the
    /// STUN servers (static) plus a freshly-minted, time-limited TURN
    /// credential (if a TURN deployment is configured) that the client
    /// merges into its `RTCPeerConnection` ICE server list. See
    /// `crate::turn` for the credential-minting scheme.
    #[serde(rename_all = "camelCase")]
    IceServers { servers: Vec<IceServerConfig> },

    /// One member's online presence on a server changed.
    #[serde(rename_all = "camelCase")]
    ServerMemberPresence {
        server_id: String,
        user_id: String,
        online: bool,
    },

    /// A new member just joined a server (e.g. accepted invite).
    #[serde(rename_all = "camelCase")]
    ServerMemberAdded {
        server_id: String,
        member: UserSummary,
    },

    /// A member left or was removed.
    #[serde(rename_all = "camelCase")]
    ServerMemberRemoved { server_id: String, user_id: String },

    /// Generic RPC reply matching a [`ClientMessage::Rpc`] by `request_id`.
    /// Exactly one of `result` / `error` is non-null.
    #[serde(rename_all = "camelCase")]
    RpcResult {
        request_id: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        result: Option<serde_json::Value>,
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "schema", schemars(with = "RpcError"))]
        error: Option<RpcError>,
    },

    /// Direct message delivery — pushed to both the recipient and the
    /// sender (echo). Persisted in `state.dm_history` until process exit.
    /// `client_msg_id` is forwarded only on the sender's echo so the UI
    /// can deterministically resolve its optimistic placeholder without
    /// resorting to body-based heuristics.
    #[serde(rename_all = "camelCase")]
    DmMessage {
        id: String,
        from_user_id: String,
        to_user_id: String,
        message: String,
        /// Server epoch milliseconds.
        timestamp: u64,
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "schema", schemars(with = "String"))]
        client_msg_id: Option<String>,
    },

    /// Acknowledges a [`ClientMessage::DmSend`] so the sender's UI can
    /// resolve its optimistic placeholder. Sent only to the original sender.
    #[serde(rename_all = "camelCase")]
    DmAck {
        id: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        #[cfg_attr(feature = "schema", schemars(with = "String"))]
        client_msg_id: Option<String>,
        /// Server epoch milliseconds.
        timestamp: u64,
    },
}

/// Structured RPC error. `code` is a stable string the client can branch on.
#[derive(Debug, Serialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct RpcError {
    pub code: String,
    pub message: String,
}

/// Shape of the `candidate` payload of `ice` messages in both directions
/// (the browser's `RTCIceCandidateInit`).
// Schema-only: the wire field stays a `serde_json::Value`.
#[cfg(feature = "schema")]
#[derive(schemars::JsonSchema)]
#[allow(dead_code)]
pub struct IceCandidateInit {
    candidate: String,
    #[serde(rename = "sdpMid")]
    sdp_mid: Option<String>,
    #[serde(rename = "sdpMLineIndex")]
    sdp_m_line_index: Option<u16>,
    #[serde(rename = "usernameFragment")]
    username_fragment: Option<String>,
}

/// A voice channel member, as listed by [`ServerMessage::Joined`] and
/// [`ServerMessage::PeerJoined`].
#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct PeerInfo {
    pub user_id: String,
    pub username: String,
    pub is_muted: bool,
    pub is_deafened: bool,
}
