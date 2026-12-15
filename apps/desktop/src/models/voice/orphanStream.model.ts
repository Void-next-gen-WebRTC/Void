/** Remote stream received through `ontrack` before the `track-map` naming its owner. */
export default interface OrphanStream {
    stream: MediaStream;
    /** `audio` or `video`. */
    kind: string;
}
