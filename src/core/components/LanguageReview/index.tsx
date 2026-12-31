import { useSession } from "@variamosple/variamos-components";
import { notify } from "../../notifications/notifications";
import { Button, ListGroup } from "react-bootstrap";
import { People, PersonGear } from "react-bootstrap-icons";
import { Language } from "../../../Domain/ProductLineEngineering/Entities/Language";
import { UseLanguageReviewOutput } from "../../hooks/useLanguageReview.type";
import { addReviewer, createReview } from "../../hooks/reviewsApi";
import AutocompleteUserSearch from "./AutocompleteUserSearch";
import { ReviewUser } from "./index.types";

export default function LanguageReview({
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
  selectedLanguage,
}: UseLanguageReviewOutput & {
  selectedLanguage: Language;
}) {
  const { user } = useSession();

  const handleStartReviewClick = async () => {
    try {
      const review = await createReview({
        languageId: selectedLanguage.id,
        status: "review",
        languageOwner: user.id,
        languageOwnerEmail: user.email,
      });
      // The owner of a new review is the account of the session
      setReview(review);
      setOwner({ id: user.id, name: user.name, email: user.email });
      setSelectedUsers([]);
      setEnableReview(true);
      setEnableReviewButton(false);
    } catch (error) {
      console.error("Error starting the review:", error);
      notify.error("The review could not be started. Please try again.");
    }
  };

  const handleAutocompleteClick = async (user: ReviewUser) => {
    // A search by name gives no address, and a reviewer is known by it
    if (!user.email) {
      notify.error("To add this reviewer, type their full e-mail address.");
      return;
    }

    try {
      await addReviewer(review.id, user.email);
      setSelectedUsers([...selectedUsers, user]);
    } catch (error) {
      console.error("Error adding the reviewer:", error);
      notify.error("The reviewer could not be added. Please try again.");
    }
  };

  if (!selectedLanguage) {
    return null;
  }

  return (
    <>
      {enableReviewButton && (
        <Button
          className="mb-3 mt-3"
          variant="primary"
          onClick={handleStartReviewClick}
        >
          Start a new review
        </Button>
      )}
      {enableReview && (
        <>
          <AutocompleteUserSearch onClick={handleAutocompleteClick} />
          {!!selectedUsers.length && (
            <>
              <div className="mt-3">
                <span>Reviewers:</span>
              </div>
              <ListGroup className="mt-2">
                {selectedUsers.map((user, index) => (
                  <ListGroup.Item action key={index}>
                    <People style={{ marginRight: "10px" }} />
                    <span>{user.name}</span>
                  </ListGroup.Item>
                ))}
              </ListGroup>
            </>
          )}
        </>
      )}
      {owner && (
        <>
          <p className="mt-3">Owner:</p>
          <ListGroup className="mt-2">
            <ListGroup.Item action>
              <PersonGear style={{ marginRight: "10px" }} />
              <span>{owner.name}</span>
            </ListGroup.Item>
          </ListGroup>
        </>
      )}
    </>
  );
}
