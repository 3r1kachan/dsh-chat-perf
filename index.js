/**
 * dsh-chat-perf — host half.
 *
 * The whole plugin is client-side: `client.js` mounts one <style> element that
 * gives offscreen chat rows `content-visibility: auto`. This Host entry exists
 * so the bundle has a row the Loader can mount; it registers nothing.
 *
 * @module dsh-chat-perf
 */

/** Plugin name; matches the bundle patch and package name. */
export const name = 'dsh-chat-perf'

/** Host half is inert: no services, no tools, no routes. */
export function apply() {}
