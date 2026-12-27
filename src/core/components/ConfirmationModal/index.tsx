import { ReactNode } from 'react';
import { Button, Modal } from 'react-bootstrap';

export interface ConfirmationModalProps {
  show: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  title?: string;
  message: ReactNode;
  size?: 'sm' | 'lg' | 'xl';
  confirmLabel?: string;
  confirmButtonVariant?: string;
  cancelLabel?: string;
  cancelButtonVariant?: string;
}

export const confirmationModalDefaultProps: ConfirmationModalProps =
  Object.freeze({
    message: '',
    show: false,
    onCancel: () => {},
    onConfirm: () => {},
  });

export default function ConfirmationModal({
  show,
  onCancel,
  onConfirm,
  title,
  message,
  size,
  confirmLabel = 'Accept',
  confirmButtonVariant = 'primary',
  cancelButtonVariant = 'secondary',
  cancelLabel = 'Cancel',
}: ConfirmationModalProps) {
  return (
    <Modal show={show} onHide={onCancel} size={size} scrollable>
      {title && (
        <Modal.Header closeButton>
          <Modal.Title as="h5">{title}</Modal.Title>
        </Modal.Header>
      )}
      <Modal.Body style={{ whiteSpace: 'pre-line' }}>{message}</Modal.Body>
      <Modal.Footer>
        <Button variant={cancelButtonVariant} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant={confirmButtonVariant} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
