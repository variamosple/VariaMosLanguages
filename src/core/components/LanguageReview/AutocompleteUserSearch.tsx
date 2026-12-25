import React, { useEffect, useState } from "react";
import { Form, FormControl, ListGroup } from "react-bootstrap";
import { PersonCircle } from "react-bootstrap-icons";
import { findReviewers, SEARCH_MIN_LENGTH } from "../../hooks/reviewsApi";
import { ReviewUser } from "./index.types";

// Wait for the typing to pause before asking the service
const SEARCH_DELAY_MS = 300;

export default function AutocompleteUserSearch({
  onClick,
}: {
  onClick?: (event: any) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ReviewUser[]>([]);

  // The service searches the accounts by name, from 3 characters, or by full
  // e-mail address: the page no longer holds the list of every account
  useEffect(() => {
    if (query.trim().length < SEARCH_MIN_LENGTH) {
      setResults([]);
      return;
    }

    let current = true;
    const timer = setTimeout(() => {
      findReviewers(query)
        .then((users) => current && setResults(users))
        .catch(() => current && setResults([]));
    }, SEARCH_DELAY_MS);

    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query]);

  const handleChange = (event) => {
    setQuery(event.target.value);
  };

  const handleClick = (user: ReviewUser) => () => {
    setResults([]);
    setQuery("");
    onClick(user);
  };

  return (
    <Form className="mt-3" onSubmit={(event) => event.preventDefault()}>
      <FormControl
        type="text"
        placeholder="Search for reviewers by name or e-mail address"
        value={query}
        onChange={handleChange}
      />
      <ListGroup>
        {results.map((user) => (
          <ListGroup.Item action onClick={handleClick(user)} key={user.id}>
            <PersonCircle style={{ marginRight: "10px" }} />
            {user.name}
          </ListGroup.Item>
        ))}
      </ListGroup>
    </Form>
  );
}
