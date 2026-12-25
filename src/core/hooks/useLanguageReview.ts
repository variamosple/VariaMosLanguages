import { useSession } from "@variamosple/variamos-components";
import { useEffect, useState } from "react";
import { Review, ReviewUser } from "../components/LanguageReview/index.types";
import {
  getOwner,
  getReviewers,
} from "../components/LanguageReview/index.utils";
import { fetchLanguageReview, lookupUsers } from "./reviewsApi";
import {
  UseLanguageReviewOutput,
  UseLanguageReviewProps,
} from "./useLanguageReview.type";

export default function useLanguageReview({
  selectedLanguage,
}: UseLanguageReviewProps): UseLanguageReviewOutput {
  const [owner, setOwner] = useState<ReviewUser>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [enableReview, setEnableReview] = useState<boolean>(false);
  const [enableReviewButton, setEnableReviewButton] = useState<boolean>(false);
  const [selectedUsers, setSelectedUsers] = useState([]);
  const [comment, setComment] = useState(null);
  const { user } = useSession();

  useEffect(() => {
    const isGuest = user.roles.find((role) => role.toLowerCase() === "guest");

    if (isGuest || !selectedLanguage) {
      return;
    }

    const fetchData = async () => {
      try {
        const languageReview = await fetchLanguageReview(selectedLanguage.id);

        if (!languageReview) {
          setReview(null);
          setEnableReview(false);
          setEnableReviewButton(true);
          setOwner(null);
          return;
        }

        // Only the accounts shown: the owner, by identifier, and the
        // reviewers, by address
        const users = await lookupUsers({
          ids: [languageReview.languageOwner],
          emails: (languageReview.reviewers || []).map(
            (reviewer) => reviewer.email
          ),
        });
        const owner = getOwner({ users, languageReview });
        const reviewers = getReviewers({ users, languageReview });

        setReview(languageReview);
        setSelectedUsers(reviewers);
        setEnableReview(true);
        setEnableReviewButton(false);
        setOwner(owner);
      } catch (error) {
        // Never keep the review of the language opened before
        setReview(null);
        setEnableReview(false);
        setEnableReviewButton(false);
        setOwner(null);
        console.error("Error reading the review of the language:", error);
      }
    };

    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    selectedLanguage,
    setEnableReview,
    setEnableReviewButton,
    setReview,
    setSelectedUsers,
    comment,
  ]);

  return {
    owner,
    setOwner,
    review,
    setReview,
    enableReview,
    setEnableReview,
    enableReviewButton,
    setEnableReviewButton,
    selectedUsers,
    setSelectedUsers,
    setComment,
  };
}
