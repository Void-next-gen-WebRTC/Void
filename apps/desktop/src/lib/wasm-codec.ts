/**
 * Singleton WASM initialization and typed codec re-exports.
 * Always call `ensureWasm()` before any encode/decode operation.
 */
import init, {
    decode_auth_response,
    decode_user_profile,
    decode_user_summary_list,
    decode_pending_request_list,
    decode_status_response,
    decode_friend_request_result,
    decode_removed_response,
    encode_register_body,
    encode_login_body,
    encode_update_profile,
    encode_friend_request_body,
} from '../pkg/core_wasm';
import type {
    AuthResponse,
    FriendRequestBody,
    FriendRequestResult,
    LoginBody,
    PendingRequest,
    RegisterBody,
    RemovedResponse,
    StatusResponse,
    UpdateProfileBody,
    UserProfile,
    UserSummary,
} from '../types/generated/proto.type';
import type { ProtoDecoder, ProtoEncoder } from '../types/protoCodec.type';

let _ready: Promise<void> | null = null;

/** Idempotent WASM initialisation — safe to call multiple times. */
export function ensureWasm(): Promise<void> {
    if (!_ready) {
        _ready = init().then(() => undefined);
    }
    return _ready as Promise<void>;
}

// wasm-bindgen types every JsValue as `any`; these signatures pin the shapes
// to the types generated from the Rust protobuf structs (`pnpm gen:types`).
export const decodeAuthResponse: ProtoDecoder<AuthResponse> = decode_auth_response;
export const decodeUserProfile: ProtoDecoder<UserProfile> = decode_user_profile;
export const decodeUserSummaryList: ProtoDecoder<UserSummary[]> = decode_user_summary_list;
export const decodePendingRequestList: ProtoDecoder<PendingRequest[]> = decode_pending_request_list;
export const decodeStatusResponse: ProtoDecoder<StatusResponse> = decode_status_response;
export const decodeFriendRequestResult: ProtoDecoder<FriendRequestResult> = decode_friend_request_result;
export const decodeRemovedResponse: ProtoDecoder<RemovedResponse> = decode_removed_response;
export const encodeRegisterBody: ProtoEncoder<RegisterBody> = encode_register_body;
export const encodeLoginBody: ProtoEncoder<LoginBody> = encode_login_body;
export const encodeUpdateProfile: ProtoEncoder<UpdateProfileBody> = encode_update_profile;
export const encodeFriendRequestBody: ProtoEncoder<FriendRequestBody> = encode_friend_request_body;
