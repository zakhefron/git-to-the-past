import { defineCloudflareConfig } from "@opennextjs/cloudflare";

/**
 * Default OpenNext Cloudflare configuration: no incremental cache, so the
 * app runs fully dynamic on the Worker. Add an R2 incremental cache here
 * (see opennext.js.org/cloudflare/caching) if ISR revalidation is wanted.
 */
export default defineCloudflareConfig();
