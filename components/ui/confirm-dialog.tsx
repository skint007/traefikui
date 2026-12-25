"use client";

import type { ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ConfirmDialogProps {
  title: string;
  description: ReactNode;
  confirmLabel: string;
  pendingLabel?: string;
  cancelLabel?: string;
  /** The dialog closes when this finishes and shows the message if it fails. */
  onConfirm: () => Promise<void> | void;
  onClose: () => void;
}

/** Mount it only while it is needed, so each opening starts without an old error. */
export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  pendingLabel = confirmLabel,
  cancelLabel = "Cancel",
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const confirm = useMutation({
    mutationFn: async () => { await onConfirm(); },
    onSuccess: onClose,
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {confirm.isError && (
          <p role="alert" className="text-sm text-destructive">{confirm.error.message}</p>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{cancelLabel}</Button>
          <Button variant="destructive" onClick={() => confirm.mutate()} disabled={confirm.isPending}>
            {confirm.isPending ? pendingLabel : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
