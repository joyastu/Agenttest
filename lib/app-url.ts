export function appUrl(): string {
  const configured = process.env.APP_URL?.trim();
  const value = configured && configured.length > 0 ? configured : "http://localhost:3001";
  return value.replace(/\/+$/, "");
}
