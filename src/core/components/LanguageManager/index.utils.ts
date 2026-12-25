import { AppConfig } from "../../../Infraestructure/AppConfig";

export function getServiceUrl(...services) {
  const service = services.join("/")
  return [AppConfig.LANGUAGES_API_URL, service].join("/");
}

export function sortAphabetically(a, b) {
  if (a.name < b.name) {
    return -1;
  }
  if (a.name > b.name) {
    return 1;
  }
  return 0;
};