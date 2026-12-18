import { ExternalServices } from "../components/LanguageReview/index.constants";
import { ReviewUser } from "../components/LanguageReview/index.types";
import { joinPath } from "../utils/PathUtils";

// The language reviews service: behind the gateway in production and in
// the kit (REACT_APP_URLBACKENDLANGUAGEREVIEWS)
const REVIEWS_URL = () =>
  process.env.REACT_APP_URLBACKENDLANGUAGEREVIEWS ||
  ExternalServices.LanguageReviewDomain;

// The reviews service needs a session on every route but /health (EV-113).
// It reads the session as the languages service does: the authToken cookie,
// sent because the service is on the same site, then the Authorization
// header when a token is stored (as AxiosConfig does)
export function sessionHeaders(): Record<string, string> {
  const token = localStorage.getItem("authToken");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function fetchReviews(path: string, query?: URLSearchParams) {
  const url = joinPath(REVIEWS_URL(), path);
  const search = query?.toString();
  return fetch(search ? `${url}?${search}` : url, {
    credentials: "same-origin",
    headers: sessionHeaders(),
  });
}

async function users(query: URLSearchParams): Promise<ReviewUser[]> {
  const response = await fetchReviews(ExternalServices.UsersContext, query);
  if (!response.ok) {
    return [];
  }
  const data = await response.json();
  return Array.isArray(data) ? data : [];
}

// The accounts shown with a review, its owner and its reviewers: the service
// no longer gives the list of every account. An address comes back only
// when it was asked for.
export function lookupUsers({
  ids = [],
  emails = [],
}: {
  ids?: string[];
  emails?: string[];
}): Promise<ReviewUser[]> {
  const query = new URLSearchParams();
  ids.filter(Boolean).forEach((id) => query.append("id", id));
  emails.filter(Boolean).forEach((email) => query.append("email", email));
  if (!query.toString()) {
    return Promise.resolve([]);
  }
  return users(query);
}

export const SEARCH_MIN_LENGTH = 3;

// At most 10 accounts whose name holds the text, identifier and name only
export function searchUsers(text: string): Promise<ReviewUser[]> {
  const search = text.trim();
  if (search.length < SEARCH_MIN_LENGTH) {
    return Promise.resolve([]);
  }
  return users(new URLSearchParams({ search }));
}
