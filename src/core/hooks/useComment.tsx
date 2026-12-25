import { Comment as CommentType } from "../components/LanguageReview/index.types";
import { addComment } from "./reviewsApi";

export function useComment({
  setComment,
}: {
  setComment?: React.Dispatch<React.SetStateAction<CommentType>>;
}) {
  // Fails when the service refuses: the caller keeps the text
  const saveComment = async (comment: CommentType) => {
    await addComment(comment);
    // The review is read again, with the new comment
    setComment?.(comment);
  };

  return { saveComment };
}
