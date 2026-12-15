//! Protobuf message types mirroring the signaling-server API contract.
//! Tag numbers MUST stay in sync with `packages/signaling-server/src/models.rs`.

use prost::Message;
use serde::{Deserialize, Serialize};

// ---------------------------------------------------------------------------
// API response types
// ---------------------------------------------------------------------------

/// Full profile of the authenticated user.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct UserProfile {
    #[prost(string, tag = "1")]
    pub id: String,
    #[prost(string, tag = "2")]
    pub username: String,
    #[prost(string, tag = "3")]
    pub display_name: String,
    #[prost(string, optional, tag = "4")]
    pub avatar: Option<String>,
    #[prost(string, optional, tag = "5")]
    pub public_key: Option<String>,
    /// Account creation, epoch milliseconds.
    #[prost(int64, tag = "6")]
    pub created_at_ms: i64,
}

/// Public user info shown in friend lists and search results.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct UserSummary {
    #[prost(string, tag = "1")]
    pub id: String,
    #[prost(string, tag = "2")]
    pub username: String,
    #[prost(string, tag = "3")]
    pub display_name: String,
    #[prost(string, optional, tag = "4")]
    pub avatar: Option<String>,
    #[prost(string, optional, tag = "5")]
    pub public_key: Option<String>,
}

/// Login or registration result.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct AuthResponse {
    /// JWT for authenticated requests.
    #[prost(string, tag = "1")]
    pub token: String,
    /// Always set by the server; optional only because it is a protobuf message field.
    #[prost(message, optional, tag = "2")]
    pub user: Option<UserProfile>,
}

/// Incoming friend request with the sender profile.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct PendingRequest {
    #[prost(string, tag = "1")]
    pub id: String,
    /// Always set by the server; optional only because it is a protobuf message field.
    #[prost(message, optional, tag = "2")]
    pub from: Option<UserSummary>,
    /// Request creation, epoch milliseconds.
    #[prost(int64, tag = "3")]
    pub created_at_ms: i64,
}

/// Generic acknowledgement, e.g. `accepted` after accepting a friend request.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct StatusResponse {
    #[prost(string, tag = "1")]
    pub status: String,
}

/// Result of sending a friend request.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct FriendRequestResult {
    #[prost(string, tag = "1")]
    pub id: String,
    #[prost(string, tag = "2")]
    pub status: String,
}

/// Result of a friendship removal.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct RemovedResponse {
    /// Whether a friendship actually existed and was removed.
    #[prost(bool, tag = "1")]
    pub removed: bool,
}

// ---------------------------------------------------------------------------
// List wrappers
// ---------------------------------------------------------------------------

/// List of users (protobuf has no top-level repeated type).
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct UserSummaryList {
    #[prost(message, repeated, tag = "1")]
    pub items: Vec<UserSummary>,
}

/// List of incoming friend requests (protobuf has no top-level repeated type).
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct PendingRequestList {
    #[prost(message, repeated, tag = "1")]
    pub items: Vec<PendingRequest>,
}

// ---------------------------------------------------------------------------
// API request types
// ---------------------------------------------------------------------------

/// Registration payload — password-free.
/// Auth relies solely on Ed25519 nonce challenge-response.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct RegisterBody {
    #[prost(string, tag = "1")]
    pub username: String,
    // tag 2 reserved (formerly password — never sent to server)
    #[prost(string, tag = "3")]
    pub display_name: String,
    #[prost(string, tag = "4")]
    pub public_key: String,
    #[prost(string, tag = "5")]
    pub nonce: String,
    #[prost(string, tag = "6")]
    pub signature: String,
}

/// Login payload — password-free.
/// Server identifies user by `public_key` via `pubkey_index`.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct LoginBody {
    // tag 1 reserved (formerly username)
    // tag 2 reserved (formerly password)
    #[prost(string, tag = "3")]
    pub public_key: String,
    #[prost(string, tag = "4")]
    pub nonce: String,
    #[prost(string, tag = "5")]
    pub signature: String,
}

/// Profile fields to change; unset fields are left untouched.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct UpdateProfileBody {
    #[prost(string, optional, tag = "1")]
    pub display_name: Option<String>,
    #[prost(string, optional, tag = "2")]
    pub avatar: Option<String>,
    #[prost(string, optional, tag = "3")]
    pub public_key: Option<String>,
}

/// Target of a friend request.
#[derive(Clone, PartialEq, Message, Serialize, Deserialize)]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "camelCase")]
pub struct FriendRequestBody {
    /// Server-side id of the user to befriend.
    #[prost(string, tag = "1")]
    pub to_user_id: String,
}
