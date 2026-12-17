function validateItem(b = {}) {
  const e = [];
  for (const f of ["title", "category", "description", "location"]) {
    if (typeof b[f] !== "string" || !b[f].trim()) e.push({ field: f, message: `${f} is required.` });
  }
  if (typeof b.title === "string" && (b.title.trim().length < 2 || b.title.trim().length > 100)) e.push({ field: "title", message: "Title must contain 2 to 100 characters." });
  if (typeof b.category === "string" && b.category.trim().length > 80) e.push({ field: "category", message: "Category must be 80 characters or fewer." });
  if (typeof b.location === "string" && b.location.trim().length > 120) e.push({ field: "location", message: "Location must be 120 characters or fewer." });
  if (typeof b.description === "string" && (b.description.trim().length < 10 || b.description.trim().length > 1000)) e.push({ field: "description", message: "Description must contain 10 to 1000 characters." });
  if (!b || !["lost", "found"].includes(b.type)) e.push({ field: "type", message: "Type must be lost or found." });
  return e;
}
function validateClaim(b = {}) {
  return b && typeof b.proof === "string" && b.proof.trim().length >= 10 && b.proof.trim().length <= 1000
    ? [] : [{ field: "proof", message: "Ownership information must contain 10 to 1000 characters." }];
}
module.exports = { validateItem, validateClaim };
