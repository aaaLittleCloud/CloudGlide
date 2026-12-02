/** Shared structural types used across the plugin modules. */

export type Logger = {
  info: (msg: string) => void;
  warn: (msg: string) => void;
};
