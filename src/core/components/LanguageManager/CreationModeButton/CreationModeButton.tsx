import { Dropdown, DropdownButton } from "react-bootstrap";
import config from '../CreateLanguageButton/CreateLanguageButton.json';
import { useLanguageContext } from "../../../context/LanguageContext/LanguageContextProvider";
import { graphicalToTextual, textualToGraphical } from "../../LanguageDetail/GraphicalMode/SyntaxCompiler";

export default function CreationModeButton({handleModeClick}) {
  const{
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
    creatingMode,
    setGraphicalModeError
  } = useLanguageContext();

  const handleSwitchModeToGraphical = () => {
    if (abstractSyntax && concreteSyntax && creatingMode !== config.modeGraphicalLabel) {
      try {
        const { elements, relationships, restrictions } = textualToGraphical(abstractSyntax, concreteSyntax);
        setElements(elements);
        setRelationships(relationships);
        setRestrictions(restrictions);
      } catch (error) {
        setGraphicalModeError((error as Error).message);
        return;
      }
    }
    setGraphicalModeError("");
    handleModeClick(config.modeGraphicalLabel);
  };

  const handleSwitchModeToTexual = () => {
    if (creatingMode !== config.modeTextualLabel) {
    const textual = graphicalToTextual(elements, relationships, restrictions, abstractSyntax, concreteSyntax);
    setAbstractSyntax(textual.abstractSyntax);
    setConcreteSyntax(textual.concreteSyntax);
  }}

    return (
      <DropdownButton size="sm" title="Mode" variant="primary" id="createLanguageDropdown">
          <Dropdown.Item onClick={handleSwitchModeToGraphical}>
            {config.modeGraphicalLabel}
          </Dropdown.Item>
          <Dropdown.Item onClick={() => {handleSwitchModeToTexual(); handleModeClick(config.modeTextualLabel)}}>
            {config.modeTextualLabel}
          </Dropdown.Item>
      </DropdownButton>
    );
  }