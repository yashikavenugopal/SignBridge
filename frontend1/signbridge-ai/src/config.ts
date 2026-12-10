// Single source of truth for Flask backend URL.
// Set VITE_API_BASE_URL in .env to override (e.g. in production).
export const API_BASE_URL =
  (import.meta as any).env?.VITE_API_BASE_URL ?? "http://localhost:5000";
