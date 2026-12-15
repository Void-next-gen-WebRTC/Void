/** `track-map` received before the `ontrack` event of the track it describes. */
export default interface PendingTrackMap {
    /** Member publishing the track. */
    userId: string;
    /** `audio` or `video`. */
    kind: string;
}
