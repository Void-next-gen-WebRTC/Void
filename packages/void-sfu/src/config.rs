// Copyright (c) 2025 Raphael Taibi. All rights reserved.
// Licensed under the Business Source License 1.1 (BUSL-1.1).
// Use of this source code is governed by the LICENSE file at the
// repository root. Change Date: 2031-04-07. Change License:
// GPL-3.0-or-later.
// SPDX-License-Identifier: BUSL-1.1

use std::sync::Arc;
use std::time::Duration;

use crate::extension::{CodecPolicy, DataChannelInterceptor, PacketInterceptor};

/// Static configuration for an [`crate::Sfu`] instance.
///
/// Defaults are sensible for low-latency real-time media.
#[derive(Clone)]
pub struct SfuConfig {
    /// ICE servers exposed in every PeerConnection configuration.
    pub ice_servers: Vec<String>,

    /// Bounded RTP forwarding channel capacity per source track.
    pub rtp_channel_capacity: usize,

    /// Interval between batched bandwidth-stats flushes.
    pub stats_flush_interval: Duration,

    /// Ordered chain of RTP interceptors. Invoked on ingress (once per
    /// packet) and on egress (once per destination). Empty by default —
    /// the hot path short-circuits when this list is empty so there is
    /// no per-packet cost unless an interceptor is registered.
    pub interceptors: Vec<Arc<dyn PacketInterceptor>>,

    /// Ordered chain of data-channel interceptors. Same hot-path contract
    /// as [`SfuConfig::interceptors`], applied to SCTP messages.
    pub dc_interceptors: Vec<Arc<dyn DataChannelInterceptor>>,

    /// Optional codec admission policy. `None` accepts every codec the
    /// underlying webrtc-rs media engine supports (default behavior).
    pub codec_policy: Option<Arc<dyn CodecPolicy>>,
}

impl std::fmt::Debug for SfuConfig {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.debug_struct("SfuConfig")
            .field("ice_servers", &self.ice_servers)
            .field("rtp_channel_capacity", &self.rtp_channel_capacity)
            .field("stats_flush_interval", &self.stats_flush_interval)
            .field(
                "interceptors",
                &format_args!("[{} registered]", self.interceptors.len()),
            )
            .field(
                "dc_interceptors",
                &format_args!("[{} registered]", self.dc_interceptors.len()),
            )
            .field(
                "codec_policy",
                &self.codec_policy.as_ref().map(|_| "<dyn CodecPolicy>"),
            )
            .finish()
    }
}

impl Default for SfuConfig {
    fn default() -> Self {
        Self {
            ice_servers: vec!["stun:stun.l.google.com:19302".to_string()],
            rtp_channel_capacity: 500,
            stats_flush_interval: Duration::from_millis(500),
            interceptors: Vec::new(),
            dc_interceptors: Vec::new(),
            codec_policy: None,
        }
    }
}
