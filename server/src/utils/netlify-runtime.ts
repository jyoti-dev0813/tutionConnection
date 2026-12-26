export function isNetlifyRuntime(): boolean {
  return Boolean(
    process.env.NETLIFY ||
      process.env.NETLIFY_BLOBS_CONTEXT ||
      process.env.NETLIFY_DB_URL ||
      process.env.SITE_ID ||
      process.env.SITE_NAME,
  );
}
