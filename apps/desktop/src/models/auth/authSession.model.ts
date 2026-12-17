import { UserProfile } from './serverAuth.model';

/** Successful login or registration: the JWT plus the authenticated user's profile. */
export interface AuthSession {
    token: string;
    user: UserProfile;
}
