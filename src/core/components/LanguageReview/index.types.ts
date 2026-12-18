export interface Reviewer {
  id: string;
  email: string;
}

export interface Comment {
  id?: string;
  content: string;
  date: string;
  status: string;
  authorName: string;
  languageReview?: number;
}

export interface Review {
  id: number;
  languageId: number;
  status: string;
  languageOwner: string;
  languageOwnerEmail: string;
  reviewers: Reviewer[];
  comments: Comment[];
}

// An account as the reviews service gives it: the address only when it was
// asked for (the reviewers are known by their address)
export interface ReviewUser {
  id: string;
  name: string;
  email?: string;
}
