export function validateIdentity(input) {
  const productName = String(input?.productName ?? "").trim();
  const companyLine = String(input?.companyLine ?? "").trim();
  if (!productName) return { error: "Product name is required." };
  if (!companyLine) return { error: "Company line is required." };
  if (productName.length > 60) return { error: "Product name must be 60 characters or fewer." };
  if (companyLine.length > 80) return { error: "Company line must be 80 characters or fewer." };
  if (/claude/i.test(productName)) return { error: "The product name cannot include Claude." };
  if (/[\u0000-\u001f]/.test(productName) || /[\u0000-\u001f]/.test(companyLine)) {
    return { error: "Control characters are not allowed." };
  }
  return { value: { productName, companyLine } };
}
