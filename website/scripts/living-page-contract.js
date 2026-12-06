import { requireSupportedClaim } from "./invariant-kernel.js";

export function validateLivingPagePublication({ noteId, page, note, route }) {
  const declaredRoute = page?.route;
  const routeMatches = declaredRoute === route
    || (typeof declaredRoute === "string"
      && declaredRoute.endsWith(".html")
      && route === declaredRoute.slice(0, -5));
  requireSupportedClaim(
    page && routeMatches,
    `No declared living route resolves ${noteId}.`,
    { noteId, route }
  );
  requireSupportedClaim(
    note
      && note.publish === true
      && note.draft !== true
      && typeof note.relativePath === "string"
      && note.relativePath.startsWith("_publish/"),
    `${noteId} is not a publishable vault record.`,
    { noteId, relativePath: note?.relativePath }
  );
  requireSupportedClaim(
    Array.isArray(page.branches) && page.branches.length > 0,
    `${noteId} has no declared branch destination.`,
    { noteId }
  );
  return { page, note };
}
