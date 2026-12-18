import "@testing-library/jest-dom";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { queryAllUsers } from "../../../DataProvider/Services/sharedUserService";
import { UsersContainer } from "./UsersContainer";

jest.mock("../../../DataProvider/Services/sharedUserService", () => ({
  queryAllUsers: jest.fn(),
  UsersFilter: function (
    this: Record<string, unknown>,
    ...[languageId, name, email, pageNumber, pageSize]: unknown[]
  ) {
    Object.assign(this, { languageId, name, email, pageNumber, pageSize });
  },
}));

// The library is shipped as ES modules, which this Jest does not load: a
// minimal stand-in of what the container uses.
jest.mock("@variamosple/variamos-components", () => {
  const { useCallback, useState } = jest.requireActual("react");
  return {
    withPageVisit: (component: unknown) => component,
    Paginator: () => null,
    usePaginatedQuery: ({ queryFunction }: { queryFunction: Function }) => {
      const [data, setData] = useState([]);
      const [isLoading, setIsLoading] = useState(false);
      const loadData = useCallback(
        async (filter: unknown) => {
          setIsLoading(true);
          const response = await queryFunction(filter);
          setData(response.data ?? []);
          setIsLoading(false);
          return response;
        },
        [queryFunction]
      );
      return {
        data,
        loadData,
        isLoading,
        filter: null,
        currentPage: 1,
        totalPages: 1,
        onPageChange: () => {},
      };
    },
  };
});

const query = queryAllUsers as jest.Mock;

describe("UsersContainer", () => {
  beforeEach(() => {
    query.mockReset();
    query.mockResolvedValue({
      transactionId: "t",
      totalCount: 1,
      data: [{ id: "u1", name: "Ann Lee" }],
    });
  });

  it("asks for nothing until 3 characters are typed", async () => {
    render(<UsersContainer languageId={7} />);

    expect(screen.getByText(/at least 3 characters/)).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox"), "an");
    await new Promise((resolve) => setTimeout(resolve, 700));
    expect(query).not.toHaveBeenCalled();
  });

  it("searches by name from 3 characters and shows no address column", async () => {
    render(<UsersContainer languageId={7} />);

    await userEvent.type(screen.getByRole("textbox"), "ann");
    await waitFor(() => expect(query).toHaveBeenCalledTimes(1), {
      timeout: 2000,
    });
    expect(query.mock.calls[0][0]).toMatchObject({
      languageId: 7,
      name: "ann",
      pageNumber: 1,
    });
    expect(await screen.findByText("Ann Lee")).toBeInTheDocument();
    expect(screen.queryByText("Email")).not.toBeInTheDocument();
  });
});
