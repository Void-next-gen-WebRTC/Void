import ChatMessage from '../models/chat/chatMessage.model';
import { DmMessage } from '../models/social/dmMessage.model';
import type {
    ServerMessageAuthenticated,
    ServerMessageDmAck,
    ServerMessageFriendRemoved,
    ServerMessageFriendRequestAccepted,
    ServerMessageFriendRequestCancelled,
    ServerMessageFriendRequestDeclined,
    ServerMessageFriendRequestReceived,
    ServerMessageRpcResult,
    ServerMessageServerMemberAdded,
    ServerMessageServerMemberPresence,
    ServerMessageServerMemberRemoved,
} from './generated/serverMessage.type';

/** Strongly-typed map of every event the signaling bus can carry, keyed by event name. */
export type SignalingEventMap = {
    // ---- Friend social events ----
    'friend-request-received': ServerMessageFriendRequestReceived;
    'friend-request-accepted': ServerMessageFriendRequestAccepted;
    'friend-request-declined': ServerMessageFriendRequestDeclined;
    'friend-request-cancelled': ServerMessageFriendRequestCancelled;
    'friend-removed': ServerMessageFriendRemoved;

    // ---- Phase 3 push events ----
    'authenticated': ServerMessageAuthenticated;
    'chat': ChatMessage;
    'server-member-presence': ServerMessageServerMemberPresence;
    'server-member-added': ServerMessageServerMemberAdded;
    'server-member-removed': ServerMessageServerMemberRemoved;
    'rpc-result': ServerMessageRpcResult;

    // ---- Direct messages (1-to-1) ----
    'dm-message': DmMessage;
    'dm-ack': ServerMessageDmAck;
};

/** Listener of one signaling bus event. */
export type SignalingEventHandler<K extends keyof SignalingEventMap> = (payload: SignalingEventMap[K]) => void;
