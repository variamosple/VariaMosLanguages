import { ExternalServices } from "../components/LanguageReview/index.constants";
import {
  Comment,
  Review,
  ReviewUser,
} from "../components/LanguageReview/index.types";
import { joinPath } from "../utils/PathUtils";

// The language reviews service: behind the gateway in production and in
// the kit (REACT_APP_URLBACKENDLANGUAGEREVIEWS, set by the Dockerfile)
const REVIEWS_URL = () =>
  process.env.REACT_APP_URLBACKENDLANGUAGEREVIEWS || "";

// The reviews service needs a session on every route but /health (EV-113).
// It reads the session as the languages service does: the authToken cookie,
// sent because the service is on the same site
export function fetchReviews(path: string, query?: URLSearchParams) {
  const url = joinPath(REVIEWS_URL(), path);
  const search = query?.toString();
  return fetch(search ? `${url}?${search}` : url, {
    credentials: "same-origin",
  });
}

async function post(path: string, body: unknown): Promise<Response> {
  const response = await fetch(joinPath(REVIEWS_URL(), path), {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`The reviews service answered ${response.status}`);
  }
  return response;
}

// The review of a language, or null: without a review the service answers
// 200 with an empty body
export async function fetchLanguageReview(
  languageId: string | number
): Promise<Review | null> {
  const response = await fetchReviews(
    joinPath(
      ExternalServices.LanguageReviewsContext,
      ExternalServices.LanguageResource,
      String(languageId)
    )
  );
  if (!response.ok) {
    throw new Error(`The reviews service answered ${response.status}`);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export async function createReview(review: {
  languageId: string | number;
  status: string;
  languageOwner: string;
  languageOwnerEmail: string;
}): Promise<Review> {
  const response = await post(ExternalServices.LanguageReviewsContext, review);
  return response.json();
}

export async function addReviewer(
  reviewId: number,
  email: string
): Promise<void> {
  await post(ExternalServices.ReviewersResource, {
    email,
    languageReview: reviewId,
  });
}

export async function addComment(comment: Comment): Promise<void> {
  await post(ExternalServices.CommentsContext, comment);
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

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// The accounts to pick a reviewer from: by full e-mail address, or by name.
// Only the first gives the address back, which a reviewer is known by.
export function findReviewers(text: string): Promise<ReviewUser[]> {
  const search = text.trim();
  return EMAIL.test(search)
    ? lookupUsers({ emails: [search] })
    : searchUsers(search);
}
