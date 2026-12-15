/** Options of {@link convertDocument}. */
export interface ConvertOptions {
    /** Name of the root type when the root schema has no `title`. */
    rootName?: string;
}

/** Options of {@link generateTypeScript}. */
export interface GenerateOptions extends ConvertOptions {
    /** Lines written as `//` comments at the top of the file. */
    banner?: string[];
    /** Fail when an exported declaration has no `description` to turn into JSDoc. */
    requireDocs?: boolean;
}

/** State shared while converting one schema document. */
export interface ConvertContext {
    /** Definition key -> exported identifier. */
    names: Map<string, string>;
    rootName: string | undefined;
}

/** Parsed command-line options of the `schema-to-ts` CLI. */
export interface CliOptions {
    out?: string;
    suffix?: string;
    check?: boolean;
    'require-docs'?: boolean;
    help?: boolean;
}
