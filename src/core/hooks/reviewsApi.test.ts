import {
  addComment,
  addReviewer,
  createReview,
  fetchLanguageReview,
  findReviewers,
  lookupUsers,
  searchUsers,
} from "./reviewsApi";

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

  it("asks only for the owner and the reviewers, with the session cookie only", async () => {
    await lookupUsers({ ids: ["u1"], emails: ["a@example.org", ""] });

    expect(fetchMock).toHaveBeenCalledWith(
      "https://app.example.org/vms_language_reviews/users?id=u1&email=a%40example.org",
      {
        credentials: "same-origin",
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
      }
    );
  });

  it("gives an empty list when the service refuses", async () => {
    fetchMock.mockResolvedValue({ ok: false, json: async () => ({}) });
    await expect(searchUsers("ana")).resolves.toEqual([]);
  });

  it("reads the empty answer of the service as no review", async () => {
    fetchMock.mockResolvedValue({ ok: true, text: async () => "" });
    await expect(fetchLanguageReview(12)).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledWith(
      "https://app.example.org/vms_language_reviews/languagereviews/language/12",
      { credentials: "same-origin" }
    );

    fetchMock.mockResolvedValue({ ok: true, text: async () => '{"id":3}' });
    await expect(fetchLanguageReview(12)).resolves.toEqual({ id: 3 });
  });

  it("does not take a refusal for a review", async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => '{"errorCode":401}',
    });
    await expect(fetchLanguageReview(12)).rejects.toThrow("401");
  });

  const review = {
    languageId: 12,
    status: "review",
    languageOwner: "u1",
    languageOwnerEmail: "a@example.org",
  };
  const comment = {
    content: "text",
    date: "2026-12-25",
    status: "open",
    authorName: "Ana",
    languageReview: 3,
  };

  it.each([
    ["languagereviews", () => createReview(review), review],
    [
      "reviewers",
      () => addReviewer(3, "a@example.org"),
      { email: "a@example.org", languageReview: 3 },
    ],
    ["comments", () => addComment(comment), comment],
  ])(
    "posts to %s of the platform, with the session cookie",
    async (path, send, body) => {
      await send();
      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe(`https://app.example.org/vms_language_reviews/${path}`);
      expect(options).toMatchObject({
        method: "POST",
        credentials: "same-origin",
      });
      expect(JSON.parse(options.body)).toEqual(body);

      fetchMock.mockResolvedValue({ ok: false, status: 500 });
      await expect(send()).rejects.toThrow("500");
    }
  );

  it("finds a reviewer by full address, or by name", async () => {
    await findReviewers(" a@example.org ");
    expect(fetchMock.mock.calls[0][0]).toMatch(/users\?email=a%40example.org$/);

    await findReviewers("ana");
    expect(fetchMock.mock.calls[1][0]).toMatch(/users\?search=ana$/);
  });
});
