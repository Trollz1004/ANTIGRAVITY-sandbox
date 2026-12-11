/**
 * A local preview may load only itself and the data URIs inside it.
 * Any network path, including a same-origin route, is outside the file.
 */
export function isAllowedResource(fileUrl: string, resource: string, pageUrl: string): boolean {
  const resolved = new URL(resource, pageUrl);
  if (resolved.protocol === "data:") return true;
  return resolved.href === new URL(fileUrl, pageUrl).href;
}
