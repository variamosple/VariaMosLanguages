import { lookupUsers, searchUsers } from "./reviewsApi";

describe("reviewsApi", () => {
  const fetchMock = jest.fn();

  beforeEach(() => {
    process.env.REACT_APP_URLBACKENDLANGUAGEREVIEWS =
      "https://app.example.org/vms_language_reviews";
    localStorage.setItem("authToken", "session-token");
    fetchMock.mockReset();
    fetchMock.mockResolvedValue({ ok: true, json: async () => [] });
    global.fetch = fetchMock as unknown as typeof fetch;
  });

  afterEach(() => {
    localStorage.clear();
    delete process.env.REACT_APP_URLBACKENDLANGUAGEREVIEWS;
  });

  it("asks only for the owner and the reviewers, with the session", async () => {
    await lookupUsers({ ids: ["u1"], emails: ["a@example.org", ""] });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://app.example.org/vms_language_reviews/users?id=u1&email=a%40example.org",
      {
        credentials: "same-origin",
        headers: { Authorization: "Bearer session-token" },
      }
    );
  });

  it("asks nothing when there is nobody to show", async () => {
    await expect(lookupUsers({ ids: [""] })).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("searches from 3 characters", async () => {
    await expect(searchUsers(" an ")).resolves.toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();

    await searchUsers("ana");
    expect(fetchMock).toHaveBeenCalledWith(
      "https://app.example.org/vms_language_reviews/users?search=ana",
      {
        credentials: "same-origin",
        headers: { Authorization: "Bearer session-token" },
      }
    );
  });

  it("gives an empty list when the service refuses", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    await expect(searchUsers("ana")).resolves.toEqual([]);
  });
});
