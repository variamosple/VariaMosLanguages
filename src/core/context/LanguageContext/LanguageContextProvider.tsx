import { createContext, useContext, useState } from "react";

export type CreatingMode = "Graphical" | "Textual";

export const LanguageContext = createContext(null);

export default function LanguageContextProvider({ children }) {
  const [creatingMode, setCreatingMode] = useState<CreatingMode>("Graphical");
  const [abstractSyntax, setAbstractSyntax] = useState("");
  const [concreteSyntax, setConcreteSyntax] = useState("");
  const [semantics, setSemantics] = useState("");
  const [elements, setElements] = useState([]);
  const [relationships, setRelationships] = useState([]);
  const [restrictions, setRestrictions] = useState({
    unique_name: {
      elements: [[]],
    },
    parent_child: [],
    quantity_element: [],
  });
  // Why the Graphical mode could not be used for the open language, if so.
  const [graphicalModeError, setGraphicalModeError] = useState("");

  const default_value = {
    creatingMode,
    setCreatingMode,
    elements,
    setElements,
    relationships,
    setRelationships,
    restrictions,
    setRestrictions,
    abstractSyntax,
    setAbstractSyntax,
    concreteSyntax,
    setConcreteSyntax,
    semantics,
    setSemantics,
    graphicalModeError,
    setGraphicalModeError,
  };

  return (
    <LanguageContext.Provider value={default_value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguageContext() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error(
      "useLanguageContext must be used within a LanguageContextProvider"
    );
  }
  return context;
}
