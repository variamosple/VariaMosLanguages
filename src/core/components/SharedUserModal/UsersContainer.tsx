import {
  usePaginatedQuery,
  withPageVisit,
} from "@variamosple/variamos-components";
import { useState } from "react";
import { Alert, Spinner } from "react-bootstrap";
import { queryAllUsers, UsersFilter } from "../../../DataProvider/Services/sharedUserService";
import { User } from "../../../Domain/ProductLineEngineering/Entities/User";
import { SearchForm } from "../SearchForm";
import { UsersList } from "./UsersList";

/** The service answers a search of 3 characters or more, never a full list. */
export const MIN_SEARCH_LENGTH = 3;

const searchable = (name?: string) =>
  (name?.trim().length ?? 0) >= MIN_SEARCH_LENGTH;

export interface UsersContainerProps {
  languageId: number;
  onShareUser?: (userId: string, languageId: number) => Promise<void>;
}

function UsersContainerComponent({
  languageId,
  onShareUser,
}: UsersContainerProps): JSX.Element {
  const [search, setSearch] = useState("");

  const {
    data: users,
    loadData: loadUsers,
    isLoading,
    currentPage,
    onPageChange,
    totalPages,
    filter: usersFilter,
  } = usePaginatedQuery<UsersFilter, User>({
    queryFunction: queryAllUsers,
    initialFilter: new UsersFilter(languageId, undefined, undefined, 1, 10),
  });

  const searchFor = (name: string) =>
    loadUsers(
      Object.assign(new UsersFilter(languageId, undefined, undefined, 1, 10), {
        ...usersFilter,
        name: name.trim(),
        pageNumber: 1,
      })
    );

  const onReset = () => {
    setSearch("");
  };

  const onSubmit = (name: string = "") => {
    setSearch(name);
    if (searchable(name)) {
      searchFor(name);
    }
  };

  const handleShareUser = async (userId: string, languageId: number) => {
    if (onShareUser) {
      await onShareUser(userId, languageId);
      if (searchable(search)) {
        searchFor(search);
      }
    }
  };

  return (
    <div>
      <SearchForm
        isLoading={isLoading}
        onSearchReset={onReset}
        onSubmit={onSubmit}
      />

      {!searchable(search) && (
        <Alert variant="info">
          Type at least {MIN_SEARCH_LENGTH} characters of a name to find an
          account.
        </Alert>
      )}

      {searchable(search) && isLoading && (
        <div className="w-100 text-center">
          <Spinner
            animation="border"
            role="status"
            variant="primary"
            className="mx-3"
          >
            <span className="visually-hidden">Loading...</span>
          </Spinner>
        </div>
      )}

      {searchable(search) && !isLoading && (
        <UsersList
          users={users}
          languageId={languageId}
          onUserClick={handleShareUser}
          currentPage={currentPage}
          onPageChange={onPageChange}
          totalPages={totalPages}
        />
      )}

    </div>
  );
};

export const UsersContainer = withPageVisit(
  UsersContainerComponent,
  "UserList"
);
