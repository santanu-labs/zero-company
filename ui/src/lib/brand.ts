/**
 * Product name shown to people (window title, wordmark, system author label).
 * Set VITE_PRODUCT_NAME at build time to rebrand; this fork defaults to
 * "Zero Company". Internal identifiers (packages, env vars, API) keep the
 * upstream Paperclip names so upstream updates still merge.
 */
const configured = (import.meta.env?.VITE_PRODUCT_NAME as string | undefined)?.trim();

export const PRODUCT_NAME: string = configured || "Zero Company";
