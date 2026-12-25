"use client";

import { useId, useState, type ReactNode } from "react";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface FilenameDialogProps {
  title: string;
  description: ReactNode;
  label: string;
  submitLabel: string;
  pendingLabel: string;
  placeholder?: string;
  initialValue?: string;
  /** Turns the typed text into the path to use. */
  toPath: (input: string) => string;
  onSubmit: (path: string) => Promise<void>;
  onClose: () => void;
}

/** Mount it only while it is needed, so each opening starts fresh. */
export function FilenameDialog({
  title,
  description,
  label,
  submitLabel,
  pendingLabel,
  placeholder,
  initialValue = "",
  toPath,
  onSubmit,
  onClose,
}: FilenameDialogProps) {
  const inputId = useId();
  const [value, setValue] = useState(initialValue);
  const path = toPath(value);
  const submit = useMutation({ mutationFn: onSubmit, onSuccess: onClose });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (path && !submit.isPending) submit.mutate(path);
          }}
        >
          <div className="space-y-2 py-4">
            <Label htmlFor={inputId}>{label}</Label>
            <Input
              id={inputId}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={placeholder}
            />
            {submit.isError && (
              <p role="alert" className="text-sm text-destructive">{submit.error.message}</p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!path || submit.isPending}>
              {submit.isPending ? pendingLabel : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
