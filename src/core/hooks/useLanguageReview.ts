import { useSession } from "@variamosple/variamos-components";
import { useEffect, useState } from "react";
import { ExternalServices } from "../components/LanguageReview/index.constants";
import { Review, ReviewUser } from "../components/LanguageReview/index.types";
import {
  getOwner,
  getReviewers,
} from "../components/LanguageReview/index.utils";
import { fetchReviews, lookupUsers } from "./reviewsApi";
import { joinPath } from "../utils/PathUtils";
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

    const servicePath = joinPath(
      ExternalServices.LanguageReviewsContext,
      ExternalServices.LanguageResource,
      String(selectedLanguage.id)
    );

    const fetchData = async () => {
      try {
        const response = await fetchReviews(servicePath);
        const data = await response.json();

        const languageReview: Review = data;

        if (selectedLanguage && !languageReview) {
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
        console.log(
          `Error trying to connect to the ${servicePath} service. Error ${error}`
        );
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
