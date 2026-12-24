/** "192.168.1.10": four numbers from 0 to 255. */
export const isIPv4 = (text: string) => {
  const parts = text.trim().split(".");
  return parts.length === 4 && parts.every((p) => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) <= 255);
};

export const isEmail = (text: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

/** Why a new password would be refused, or null. The same rules as the backend. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return "Use at least 8 characters.";
  if (password.length > 50) return "Use at most 50 characters.";
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) return "Use lowercase and uppercase letters.";
  if (!/\d/.test(password)) return "Add a digit.";
  if (!/[^A-Za-z\d\s]/.test(password)) return "Add a symbol, such as ! or @.";
  return null;
}
