import { apiFetchProto } from './http-client';
import {
    ensureWasm,
    encodeFriendRequestBody,
    decodeUserSummaryList,
    decodePendingRequestList,
    decodeFriendRequestResult,
    decodeStatusResponse,
    decodeRemovedResponse,
} from '../lib/wasm-codec';
import { UserSummary } from '../models/auth/serverAuth.model';
import { FriendRequestResult, PendingRequest } from '../models/social/friend.model';

/** GET /api/friends — accepted friends list. */
export const listFriends = async (): Promise<UserSummary[]> => {
    await ensureWasm();
    const res = await apiFetchProto('/api/friends');
    return decodeUserSummaryList(res);
};

/**
 * POST /api/friends/request — sends a friend request.
 * @param toUserId - Target user's server-side UUID.
 */
export const sendFriendRequest = async (toUserId: string): Promise<FriendRequestResult> => {
    await ensureWasm();
    const bytes = encodeFriendRequestBody({ toUserId });
    const res = await apiFetchProto('/api/friends/request', { method: 'POST', body: bytes });
    return decodeFriendRequestResult(res);
};

/** GET /api/friends/pending — incoming pending requests. */
export const listPending = async (): Promise<PendingRequest[]> => {
    await ensureWasm();
    const res = await apiFetchProto('/api/friends/pending');
    return decodePendingRequestList(res);
};

/**
 * POST /api/friends/:id/accept — accepts a pending request.
 * @param requestId - Friend request UUID.
 */
export const acceptRequest = async (requestId: string): Promise<{ status: string }> => {
    await ensureWasm();
    const res = await apiFetchProto(`/api/friends/${requestId}/accept`, { method: 'POST' });
    return decodeStatusResponse(res);
};

/**
 * POST /api/friends/:id/reject — rejects a pending request.
 * @param requestId - Friend request UUID.
 */
export const rejectRequest = async (requestId: string): Promise<{ status: string }> => {
    await ensureWasm();
    const res = await apiFetchProto(`/api/friends/${requestId}/reject`, { method: 'POST' });
    return decodeStatusResponse(res);
};

/**
 * DELETE /api/friends/:id — removes a friend or cancels a request.
 * @param friendshipId - Friendship record UUID.
 */
export const removeFriend = async (friendshipId: string): Promise<{ removed: boolean }> => {
    await ensureWasm();
    const res = await apiFetchProto(`/api/friends/${friendshipId}`, { method: 'DELETE' });
    return decodeRemovedResponse(res);
};

/**
 * DELETE /api/friends/by-user/:userId — removes friendship with a given user.
 * @param userId - Target user's server-side UUID.
 */
export const removeFriendByUser = async (userId: string): Promise<{ removed: boolean }> => {
    await ensureWasm();
    const res = await apiFetchProto(`/api/friends/by-user/${userId}`, { method: 'DELETE' });
    return decodeRemovedResponse(res);
};

