import { useSession } from "@variamosple/variamos-components";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {  Alert,Button,Form,InputGroup,ListGroup,Spinner,Container,Row } from "react-bootstrap";
import Comment from "./Comment/Comment";
import { capitalize, formatCode, getFormattedDate } from "./index.utils";
import ProjectService from "../../../Application/Project/ProjectService";
import { Language } from "../../../Domain/ProductLineEngineering/Entities/Language";
import { User } from "../../../Domain/ProductLineEngineering/Entities/User";
import { LanguageDetailProps } from "./index.types";
import LanguageChanges from "./LanguageChanges";
import { listLanguageChanges } from "./listLanguageChanges";
import config from "../LanguageManager/CreateLanguageButton/CreateLanguageButton.json";
import {
  graphicalToTextual,
  textualToGraphical,
} from "./GraphicalMode/SyntaxCompiler";
import TextualMode from "./TextualMode/TextualMode";
import GraphicalMode from "./GraphicalMode/GraphicalMode";
import GraphicalModeBoundary from "./GraphicalMode/GraphicalModeBoundary";
import { Comment as CommentType } from "../LanguageReview/index.types";
import { useComment } from "../../hooks/useComment";
import { useLanguageContext, CreatingMode } from "../../context/LanguageContext/LanguageContextProvider";
import { Tab, Tabs } from "react-bootstrap";
import CreationModeButton from "../LanguageManager/CreationModeButton/CreationModeButton";
import Semantics from "./Semantics";
import ConfirmationModal, {ConfirmationModalProps, confirmationModalDefaultProps} from "../ConfirmationModal";
import SharedUserModal from "../SharedUserModal";
import { SharedUserTable } from "../SharedUserTable/SharedUserTable";
import { notify } from "../../notifications/notifications";
import { querySharedUsers, shareLanguageWithUser, unshareLanguageWithUser } from "../../../DataProvider/Services/sharedUserService";
import { is } from "immer/dist/internal";


const DEFAULT_SYNTAX = "{}";
const DEFAULT_STATE_ACCEPT = "PENDING";
const DEFAULT_ELEMENTS = [];
const DEFAULT_RELATIONSHIPS = [];
const DEFAULT_RESTRICTIONS = {
  unique_name: {
    elements: [[]],
  },
  parent_child: [],
  quantity_element: [],
};

const COMMENT_STATUS_OPEN = "open";

export default function LanguageDetail({
  language,
  isCreatingLanguage,
  review,
  setComment,
  setEditLanguage
}: LanguageDetailProps) {
  const { user } = useSession()
  const [showSpinner, setShowSpinner] = useState(false);
  const [showErrorMessage, setShowErrorMessage] = useState(false);
  const [disableSaveButton, setDisableSaveButton] = useState(false);
  const [errorMessage, setErrorMessage] = useState(String());
  const [languageName, setLanguageName] = useState(String());
  const [languageOwner, setLanguageOwner] = useState(String());
  const [languageType, setLanguageType] = useState(String());
  const [commentContent, setCommentContent] = useState(String());
  const [savingComment, setSavingComment] = useState(false);
  const { saveComment } = useComment({ setComment });
  const { setCreatingMode } = useLanguageContext();
  const [sharedUserModal, setSharedUserModal] = useState(false);
  const [confirmModalState, setConfirmModalState] = useState<ConfirmationModalProps>({...confirmationModalDefaultProps});
  const [isOwner, setIsOwner] = useState(false);
  const [isUserWithSharedAcces, setIsUserWithSharedAcces] = useState(false);
  const [isLanguageDirector, setIsLanguageDirector] = useState(false);
  const [activeTab, setActiveTab] = useState('information');
  const [sharedUsers, setSharedUsers] = useState<User[]>([]);

  async function loadSharedUsers(): Promise<void> {
    if (!language?.id) {
      setSharedUsers([]);
      return;
    }
    const response = await querySharedUsers(language.id);
    // Refused (403) for an account that is neither owner nor collaborator.
    setSharedUsers(response.data ?? []);
  };

  const handleShareUser = async (userId: string, languageId: number) => {
    await shareLanguageWithUser(languageId, userId);
    loadSharedUsers();
  };

  useEffect(() => {
      setIsOwner(language?.accessLevel?.toLowerCase() === "owner");
      setIsUserWithSharedAcces(language?.accessLevel?.toLowerCase() === "shared");
      setIsLanguageDirector(user.roles.find((role) => role.toLowerCase() === "language director")=== "language director");
    },[user, language])

  useEffect(() => {
    if (activeTab === 'information') {
      loadSharedUsers();
    }
  },[activeTab, language])


  const {
    abstractSyntax,
    setAbstractSyntax,
    concreteSyntax,
    setConcreteSyntax,
    semantics,
    setSemantics,
    elements,
    relationships,
    restrictions,
    setElements,
    setRelationships,
    setRestrictions,
    creatingMode,
    graphicalModeError,
    setGraphicalModeError,
  } = useLanguageContext();

  // Read when a language opens; a change of mode must not load it again.
  const creatingModeRef = useRef(creatingMode);
  creatingModeRef.current = creatingMode;
  // Textual mode chosen by a fallback, not by the user: the next language
  // opens in Graphical mode again.
  const isFallbackRef = useRef(false);

  useEffect(() => {
    if (isCreatingLanguage) {
      setLanguageName(String());
      setLanguageType("Domain");
      setAbstractSyntax(DEFAULT_SYNTAX);
      setConcreteSyntax(DEFAULT_SYNTAX);
      setSemantics(DEFAULT_SYNTAX);
      setElements(DEFAULT_ELEMENTS);
      setRelationships(DEFAULT_RELATIONSHIPS);
      setRestrictions(DEFAULT_RESTRICTIONS);
      setGraphicalModeError("");
      if (isFallbackRef.current) {
        isFallbackRef.current = false;
        setCreatingMode(config.modeGraphicalLabel);
      }
    }
  }, [
    isCreatingLanguage,
    setCreatingMode,
    setGraphicalModeError,
    setAbstractSyntax,
    setConcreteSyntax,
    setElements,
    setRelationships,
    setRestrictions,
    setSemantics
  ]);

  useEffect(() => {
    if (language && !isCreatingLanguage) {
      setLanguageName(language.name || "");
      setLanguageOwner(language.ownerName || "");
      setLanguageType(capitalize(language.type));
      const abstractSyntax = formatCode(language.abstractSyntax || {});
      const concreteSyntax = formatCode(language.concreteSyntax || {});
      setAbstractSyntax(abstractSyntax);
      setConcreteSyntax(concreteSyntax);
      setSemantics(formatCode(language.semantics || {}));
      setGraphicalModeError("");

      if (
        creatingModeRef.current === config.modeGraphicalLabel ||
        isFallbackRef.current
      ) {
        try {
          const graphical = textualToGraphical(abstractSyntax, concreteSyntax);
          setElements(graphical.elements);
          setRelationships(graphical.relationships);
          setRestrictions(graphical.restrictions);
          isFallbackRef.current = false;
          setCreatingMode(config.modeGraphicalLabel);
        } catch (error) {
          // Valid JSON the forms cannot show: open it as text, unchanged.
          setElements(DEFAULT_ELEMENTS);
          setRelationships(DEFAULT_RELATIONSHIPS);
          setRestrictions(DEFAULT_RESTRICTIONS);
          isFallbackRef.current = true;
          setCreatingMode(config.modeTextualLabel);
          setGraphicalModeError((error as Error).message);
        }
      }
    }
    setShowErrorMessage(false);
  }, [
    language,
    isCreatingLanguage,
    setAbstractSyntax,
    setConcreteSyntax,
    setElements,
    setRelationships,
    setRestrictions,
    setSemantics,
    setCreatingMode,
    setGraphicalModeError,
  ]);

  // A form has failed: go on in Textual mode, with the changes applied so far.
  const handleGraphicalModeCrash = (error: Error) => {
    const textual = graphicalToTextual(
      elements,
      relationships,
      restrictions,
      abstractSyntax,
      concreteSyntax
    );
    setAbstractSyntax(textual.abstractSyntax);
    setConcreteSyntax(textual.concreteSyntax);
    isFallbackRef.current = true;
    setCreatingMode(config.modeTextualLabel);
    setGraphicalModeError(error.message);
  };

  // The syntaxes as "Save" sends them, in both modes
  const getSyntaxesToSave = useCallback(
    () =>
      creatingMode === config.modeGraphicalLabel
        ? graphicalToTextual(
            elements,
            relationships,
            restrictions,
            abstractSyntax,
            concreteSyntax
          )
        : { abstractSyntax, concreteSyntax },
    [creatingMode, elements, relationships, restrictions, abstractSyntax, concreteSyntax]
  );

  // What "Save" would change in the open language; undefined when it cannot be
  // told, which never prevents from saving.
  const changes = useMemo(() => {
    if (!language || isCreatingLanguage) return undefined;
    try {
      return listLanguageChanges(language, {
        name: languageName,
        type: languageType,
        ...getSyntaxesToSave(),
        semantics,
      });
    } catch (error) {
      console.error("The changes of the language cannot be listed:", error);
      return undefined;
    }
  }, [language, isCreatingLanguage, languageName, languageType, getSyntaxesToSave, semantics]);
  const hasNothingToSave = changes?.length === 0;

  const handleServiceCallback = ({ messageError }) => {
    setShowSpinner(false);
    setDisableSaveButton(false);

    if (messageError) {
      setShowErrorMessage(true);
      setErrorMessage(messageError);
      return;
    }

    notify.success("Language saved successfuly.");
    setShowErrorMessage(false);    
    setErrorMessage("");
    setEditLanguage(false);
  };

  const handleNameChange = (event) => {
    const currentName = event.target.value;
    setLanguageName(currentName);
  };

  const handleLanguageTypeChange = (event) => {
    const currentType = event.target.value;
    setLanguageType(currentType);
  };

  const handleSaveLanguage = () => {
    const syntaxes = getSyntaxesToSave();
    const service = new ProjectService();
    const currentLanguage: Language = {
      ...(isCreatingLanguage ? {} : { id: language?.id }),
      name: languageName,
      type: languageType.toUpperCase(),
      ...(isCreatingLanguage
        ? { stateAccept: DEFAULT_STATE_ACCEPT }
        : { stateAccept: language?.stateAccept }),
      ...syntaxes,
      semantics,
    };

    try {
      isCreatingLanguage
        ? service.createLanguage(handleServiceCallback, currentLanguage)
        : service.updateLanguage(
          handleServiceCallback,
          currentLanguage,
          String(language.id)
        );

      setShowSpinner(true);
      setDisableSaveButton(true);
    } catch (e) {
      setErrorMessage((e as Error).message);
      setShowErrorMessage(true);
      setShowSpinner(false);
    }
  };

  const handleCancel = () => {
    setEditLanguage(false);
  };

  const handleModeClick = (mode: CreatingMode) => {
    isFallbackRef.current = false;
    setCreatingMode(mode);
  };

  const handleSharedUserDelete = (userId: string) => {
    setConfirmModalState({
      ...confirmationModalDefaultProps,
      show: true,
      message: "Are you sure you want to remove this user's access?",
      onConfirm: async () => {
        setConfirmModalState((currentState) => ({...currentState, show: false }));
        await unshareLanguageWithUser(language?.id!, userId);
        loadSharedUsers();
      },
      onCancel: () => setConfirmModalState((currentState) => ({...currentState, show: false })),
      confirmButtonVariant: "danger",
    });
  };

  const confirmSave = () => {
    setConfirmModalState({
      ...confirmationModalDefaultProps,
      show: true,
      ...(changes
        ? {
            title: `Save changes to "${language.name}"?`,
            message: <LanguageChanges sections={changes} />,
            size: "lg",
            confirmLabel: "Save",
          }
        : { message: "Are you sure you want to save the language?" }),
      onConfirm: () => {
        setConfirmModalState((currentState) => ({...currentState, show: false, }));
        handleSaveLanguage();
      },
      onCancel: () => setConfirmModalState((currentState) => ({...currentState, show: false})),
    });
  }

  const confirmCancel = () => {
    setConfirmModalState({
      ...confirmationModalDefaultProps,
      show: true,
      message: "All the changes (exept the shared users) will be lost. Are you sure you want to cancel?",
      onConfirm: () => {
        setConfirmModalState((currentState) => ({...currentState, show: false, }));
        handleCancel();
      },
      confirmButtonVariant: "danger",
      onCancel: () => setConfirmModalState((currentState) => ({...currentState, show: false, }))
    });
  }

  if (!language && !isCreatingLanguage) {
    return (
      <Alert variant="primary" className="mb-3 mt-3">
        Please select a language from the left menu or select on "Create
        language" to create a new one.
      </Alert>
    );
  }

  return (
    <>
      <br />
      <div className='d-flex gap-1'>
        <Button
          variant="secondary"
          onClick={confirmCancel}
          disabled={disableSaveButton}
        >
          Cancel
        </Button>
        { (isUserWithSharedAcces || isOwner ||isLanguageDirector || isCreatingLanguage)&& (<Button
          variant="primary"
          onClick={confirmSave}
          disabled={disableSaveButton || hasNothingToSave}
        >
          Save
        </Button>)}
        { (isOwner) && (<Button
          variant="primary"
          className="btn-Variamos-green"
          onClick={()=>setSharedUserModal(true)}
        >
          Share
        </Button>)}
        { hasNothingToSave && (isUserWithSharedAcces || isOwner || isLanguageDirector) && (
          <span className="text-muted small align-self-center ms-2">No changes to save</span>
        )}
      </div>
      <br />
      <Container>
        <Row>
          {showSpinner && (
            <Container className="mb-3 mt-3 center">
              <Spinner animation="border" role="status" variant="primary">
                <span className="visually-hidden">Loading...</span>
              </Spinner>
            </Container>
          )}
          {showErrorMessage && (
            <Alert variant="danger" className="mb-3 mt-3">
              {errorMessage}
            </Alert>
          )}
          {graphicalModeError && (
            <Alert variant="warning" className="mb-3 mt-3">
              This language cannot be shown in Graphical mode (
              {graphicalModeError}). You can go on in Textual mode: nothing has
              been removed.
            </Alert>
          )}
        </Row>
      </Container>
      <Tabs 
        defaultActiveKey="information" 
        id="uncontrolled-tab" 
        activeKey={activeTab} 
        onSelect={(key) => setActiveTab(key || 'information')}
      >
        <Tab eventKey="information" title="Information">
          <InputGroup className="mb-3 mt-3">
            <InputGroup.Text id="inputGroup-sizing-default">Owner</InputGroup.Text>
            <Form.Control
              aria-label="Default"
              aria-describedby="inputGroup-sizing-default"
              value={languageOwner}
              disabled
            />
          </InputGroup>
          <InputGroup className="mb-3 mt-3">
            <InputGroup.Text id="inputGroup-sizing-default">Name</InputGroup.Text>
            <Form.Control
              aria-label="Default"
              aria-describedby="inputGroup-sizing-default"
              value={languageName}
              onChange={handleNameChange}
            />
            <Form.Select
              aria-label="Default"
              aria-describedby="inputGroup-sizing-default"
              value={languageType}
              onChange={handleLanguageTypeChange}
            >
              <option>Scope</option>
              <option>Domain</option>
              <option>Application</option>
              <option>Adaptation</option>
            </Form.Select>
          </InputGroup>

          <InputGroup className="mb-3">
            <InputGroup.Text id="inputGroup-sizing-default">Status</InputGroup.Text>
            <Form.Select
              aria-label="Default"
              aria-describedby="inputGroup-sizing-default"
            >
              <option>Pending</option>
              <option>Approved</option>
            </Form.Select>
          </InputGroup>
          {(isOwner||isUserWithSharedAcces||isLanguageDirector) && <SharedUserTable
            onSharedUserDelete={handleSharedUserDelete}
            users={sharedUsers}
            isOwner={isOwner}
          />}

        </Tab>
        <Tab eventKey="syntax" title="Syntax">
          <br />
          <CreationModeButton handleModeClick={handleModeClick} />
          <br />
          {creatingMode === config.modeTextualLabel && <TextualMode />}
          {creatingMode === config.modeGraphicalLabel && (
            <GraphicalModeBoundary onError={handleGraphicalModeCrash}>
              <GraphicalMode />
            </GraphicalModeBoundary>
          )}
        </Tab>
        <Tab eventKey="semantics" title="Semantics" id="uncontrolled-tab" className="my-3">
          <Semantics isActive={activeTab === 'semantics'} />
        </Tab>
        <Tab eventKey="comments" title="Comments">
          {/* Add Comment */}
          <Form className="mb-3">
            <Form.Group className="mb-3" controlId="exampleForm.ControlTextarea1">
              <Form.Label>New comment</Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                placeholder={
                  !review ? "Create a new review in order to enable comments" : ""
                }
                disabled={!review}
                value={commentContent}
                onChange={(event) => {
                  setCommentContent(event.target.value);
                }}
              />
            </Form.Group>
            <Button
              variant="primary"
              disabled={!review || !commentContent || savingComment}
              onClick={async () => {
                const comment: CommentType = {
                  content: commentContent,
                  date: getFormattedDate(),
                  status: COMMENT_STATUS_OPEN,
                  authorName: user.name,
                  languageReview: review.id,
                };
                setSavingComment(true);
                try {
                  await saveComment(comment);
                  setCommentContent(String());
                } catch (error) {
                  console.error("Error saving the comment:", error);
                  notify.error("The comment could not be saved. Please try again.");
                } finally {
                  setSavingComment(false);
                }
              }}
            >
              Add Comment
            </Button>
          </Form>

          {/* List Comments */}
          <ListGroup>
            {review &&
              review.comments &&
              review.comments.length &&
              review.comments
                .map((comment, index) => {
                  return (
                    <ListGroup.Item key={index}>
                      <Comment comment={comment} />
                    </ListGroup.Item>
                  );
                })
                .reverse()}

            {!review || !review?.comments || !review?.comments.length ? (
              <Alert variant="secondary" className="mb-3 mt-3">
                There are no comments available.
              </Alert>
            ) : (
              false
            )}
          </ListGroup>
        </Tab>
      </Tabs>
      <ConfirmationModal {...confirmModalState} />
      <SharedUserModal
        show={sharedUserModal}
        languageId={language?.id}
        onClose={() => setSharedUserModal(false)}
        onShareUser={handleShareUser}
      />
    </>
  );
}
