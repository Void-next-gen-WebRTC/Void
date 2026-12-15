// Copyright (c) 2025 Raphael Taibi. All rights reserved.
// Licensed under the Business Source License 1.1 (BUSL-1.1).
// Use of this source code is governed by the LICENSE file at the
// repository root. Change Date: 2031-04-07. Change License:
// GPL-3.0-or-later.
// SPDX-License-Identifier: BUSL-1.1

//! Tears down forwarders whose source track the publisher stopped sending
//! (`removeTrack` on the client, e.g. screen share ended), detected on the
//! next client-initiated renegotiation offer.

use std::collections::{HashMap, HashSet};
use std::sync::Arc;

use tracing::{debug, warn};
use webrtc::peer_connection::RTCPeerConnection;
use webrtc::sdp::SessionDescription;
use webrtc::track::track_local::track_local_static_rtp::TrackLocalStaticRTP;
use webrtc::track::track_local::TrackLocal;

use crate::forwarder::ForwarderState;
use crate::id::{PeerId, RoomId};
use crate::sfu::SfuInner;
use crate::signal::Outbound;

use super::renegotiate::spawn_renegotiation_offer;

/// Track ids the remote side is still sending, as announced by `msid` in
/// its offer. Mirrors webrtc-rs's own `track_details_from_sdp`, which is
/// where `TrackRemote::id()` (and thus `ForwarderState::track_id`) comes from.
pub(super) fn published_track_ids(desc: &SessionDescription) -> HashSet<String> {
    let mut ids = HashSet::new();
    for media in &desc.media_descriptions {
        if media.media_name.port.value == 0
            || media.has_attribute("recvonly")
            || media.has_attribute("inactive")
        {
            continue;
        }
        for attr in &media.attributes {
            let Some(value) = attr.value.as_deref() else {
                continue;
            };
            let mut parts = value.split(' ');
            let track_id = match attr.key.as_str() {
                // a=msid:<stream_id> <track_id>
                "msid" => parts.nth(1),
                // a=ssrc:<ssrc> msid:<stream_id> <track_id>
                "ssrc" if parts.nth(1).is_some_and(|p| p.starts_with("msid:")) => parts.next(),
                _ => None,
            };
            if let Some(id) = track_id {
                ids.insert(id.to_owned());
            }
        }
    }
    ids
}

/// Removes every forwarder of `publisher` whose track is no longer in
/// `published`, tells the other members (`TrackUnmap`) and detaches the
/// matching destination tracks from their PCs with one renegotiation each.
pub(super) async fn prune_unpublished_tracks(
    inner: &Arc<SfuInner>,
    publisher: &PeerId,
    room_id: &RoomId,
    published: &HashSet<String>,
) {
    let Some(room) = inner.rooms.get(room_id).map(|r| Arc::clone(r.value())) else {
        return;
    };

    let stale: Vec<Arc<ForwarderState>> = room
        .forwarders
        .iter()
        .filter(|kv| {
            let f = kv.value();
            f.source_peer == *publisher && !published.contains(f.track_id.as_ref())
        })
        .map(|kv| Arc::clone(kv.value()))
        .collect();
    if stale.is_empty() {
        return;
    }

    let mut per_destination: HashMap<PeerId, Vec<Arc<TrackLocalStaticRTP>>> = HashMap::new();
    for forwarder in &stale {
        room.forwarders.remove(&forwarder.media_source_id);
        forwarder.shutdown.notify_one();
        for kv in forwarder.destination_tracks.iter() {
            per_destination
                .entry(kv.key().clone())
                .or_default()
                .push(Arc::clone(kv.value()));
        }
        forwarder.destination_tracks.clear();
    }

    // Unmap first so clients drop the tile before the renegotiation lands.
    let members: Vec<PeerId> = room
        .members
        .iter()
        .map(|m| m.clone())
        .filter(|m| m != publisher)
        .collect();
    for member in members {
        let Some(entry) = inner.peers.get(&member).map(|e| Arc::clone(e.value())) else {
            continue;
        };
        for forwarder in &stale {
            let outbound = Outbound::TrackUnmap {
                source_peer: publisher.clone(),
                track_id: forwarder.track_id.to_string(),
                stream_id: forwarder.stream_id.to_string(),
                kind: forwarder.kind.to_string(),
            };
            if let Err(e) = entry.sink.deliver(&member, outbound).await {
                debug!("track-unmap delivery failed for {}: {:?}", member, e);
            }
        }
    }

    for (destination, tracks) in per_destination {
        let Some(entry) = inner.peers.get(&destination).map(|e| Arc::clone(e.value())) else {
            continue;
        };
        let Some(pc) = entry.peer_connection.lock().await.clone() else {
            continue;
        };
        if detach_tracks(&pc, &tracks).await {
            let sink = Arc::clone(&entry.sink);
            tokio::spawn(async move {
                spawn_renegotiation_offer(pc, sink, destination).await;
            });
        }
    }
}

/// Removes the senders carrying any of `tracks`. Returns whether at least
/// one sender was removed (i.e. a renegotiation is needed).
async fn detach_tracks(pc: &Arc<RTCPeerConnection>, tracks: &[Arc<TrackLocalStaticRTP>]) -> bool {
    let mut removed = false;
    for sender in pc.get_senders().await {
        let Some(local) = sender.track().await else {
            continue;
        };
        if !carries_any(&local, tracks) {
            continue;
        }
        match pc.remove_track(&sender).await {
            Ok(()) => removed = true,
            Err(e) => warn!("remove_track failed: {:?}", e),
        }
    }
    removed
}

fn carries_any(
    local: &Arc<dyn TrackLocal + Send + Sync>,
    tracks: &[Arc<TrackLocalStaticRTP>],
) -> bool {
    let local_ptr = Arc::as_ptr(local).cast::<()>();
    tracks
        .iter()
        .any(|t| Arc::as_ptr(t).cast::<()>() == local_ptr)
}

#[cfg(test)]
mod tests {
    use super::*;
    use webrtc::peer_connection::sdp::session_description::RTCSessionDescription;

    fn parse(media: &str) -> SessionDescription {
        let sdp = format!(
            "v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\n{}",
            media
        );
        RTCSessionDescription::offer(sdp)
            .and_then(|d| d.unmarshal())
            .expect("valid sdp")
    }

    #[test]
    fn keeps_sending_tracks_from_msid() {
        let desc = parse(
            "m=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=mid:0\r\na=sendrecv\r\na=msid:s1 mic\r\n\
             m=video 9 UDP/TLS/RTP/SAVPF 96\r\na=mid:1\r\na=sendonly\r\na=msid:s2 screen\r\n",
        );
        let ids = published_track_ids(&desc);
        assert!(ids.contains("mic"));
        assert!(ids.contains("screen"));
    }

    #[test]
    fn drops_recvonly_inactive_and_rejected_sections() {
        let desc = parse(
            "m=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=mid:0\r\na=sendrecv\r\na=msid:s1 mic\r\n\
             m=video 9 UDP/TLS/RTP/SAVPF 96\r\na=mid:1\r\na=recvonly\r\na=msid:s2 screen\r\n\
             m=video 9 UDP/TLS/RTP/SAVPF 96\r\na=mid:2\r\na=inactive\r\na=msid:s3 cam\r\n\
             m=video 0 UDP/TLS/RTP/SAVPF 96\r\na=mid:3\r\na=msid:s4 old\r\n",
        );
        let ids = published_track_ids(&desc);
        assert_eq!(ids, HashSet::from(["mic".to_string()]));
    }

    #[test]
    fn reads_ssrc_msid_form() {
        let desc = parse(
            "m=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=mid:0\r\na=sendrecv\r\n\
             a=ssrc:1234 cname:x\r\na=ssrc:1234 msid:s1 mic\r\n",
        );
        assert_eq!(
            published_track_ids(&desc),
            HashSet::from(["mic".to_string()])
        );
    }
}
