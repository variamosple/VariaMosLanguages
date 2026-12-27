import "@testing-library/jest-dom";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import LanguageDetail from ".";
import LanguageContextProvider from "../../context/LanguageContext/LanguageContextProvider";

const mockUpdateLanguage = jest.fn();
const mockUser = { id: "u", name: "U", email: "u@example.test", roles: [] };

// Shipped as ES modules, which this Jest does not load
jest.mock("@variamosple/variamos-components", () => ({
  useSession: () => ({ user: mockUser }),
}));
jest.mock("../../../Application/Project/ProjectService", () =>
  function () {
    return { updateLanguage: mockUpdateLanguage };
  }
);
jest.mock("../../../DataProvider/Services/sharedUserService", () => ({
  querySharedUsers: async () => ({ data: [] }),
}));
jest.mock("../SharedUserModal", () => () => null);
jest.mock("../../hooks/useComment", () => ({ useComment: () => ({}) }));
jest.mock("./Semantics", () => () => null);

const language: any = {
  id: 7,
  name: "Features",
  type: "DOMAIN",
  stateAccept: "ACTIVE",
  accessLevel: "OWNER",
  abstractSyntax: { elements: { Root: { properties: [] } } },
  concreteSyntax: { elements: { Root: { label: "Root", width: 100 } } },
  semantics: null,
};

const renderLanguage = (props = {}) =>
  render(
    <LanguageContextProvider>
      <LanguageDetail
        language={language}
        isCreatingLanguage={false}
        review={null}
        setComment={jest.fn()}
        setEditLanguage={jest.fn()}
        {...props}
      />
    </LanguageContextProvider>
  );

const getSave = () => screen.getAllByRole("button", { name: "Save" })[0];

describe("saving a language", () => {
  beforeEach(() => mockUpdateLanguage.mockReset());

  it("has nothing to save until something changes, and again once it is put back", async () => {
    renderLanguage();
    expect(getSave()).toBeDisabled();
    expect(screen.getByText("No changes to save")).toBeInTheDocument();

    const name = screen.getByDisplayValue("Features");
    await userEvent.type(name, "!");
    expect(getSave()).toBeEnabled();
    expect(screen.queryByText("No changes to save")).not.toBeInTheDocument();

    await userEvent.type(name, "{Backspace}");
    expect(getSave()).toBeDisabled();
  });

  it("shows the changes, then sends exactly them", async () => {
    renderLanguage();
    await userEvent.type(screen.getByDisplayValue("Features"), " 2");
    await userEvent.click(getSave());

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent('Save changes to "Features"?');
    expect(dialog).toHaveTextContent('ChangedName: "Features" → "Features 2"');
    expect(mockUpdateLanguage).not.toHaveBeenCalled();

    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    const [, sent, id] = mockUpdateLanguage.mock.calls[0];
    expect([id, sent.name, sent.type]).toEqual(["7", "Features 2", "DOMAIN"]);
    expect(JSON.parse(sent.abstractSyntax)).toEqual(language.abstractSyntax);
    expect(JSON.parse(sent.concreteSyntax)).toEqual(language.concreteSyntax);
    expect(sent.semantics).toBe("{}");
  });

  it("lets a new language be saved", () => {
    renderLanguage({ language: null, isCreatingLanguage: true });
    expect(getSave()).toBeEnabled();
    expect(screen.queryByText("No changes to save")).not.toBeInTheDocument();
  });
});
