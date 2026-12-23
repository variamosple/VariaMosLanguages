import axios from "axios";
import { AppConfig } from "./AppConfig";

// The session travels only in the httpOnly cookie of the admin
// (withCredentials): nothing of it is read from the browser storage.

export const ADMIN_CLIENT = axios.create({
  baseURL: AppConfig.ADMIN_API_URL,
  timeout: 30000,
  withCredentials: true,
});

export const LANGUAGES_CLIENT = axios.create({
  baseURL: AppConfig.LANGUAGES_API_URL,
  timeout: 30000,
  withCredentials: true,
});
